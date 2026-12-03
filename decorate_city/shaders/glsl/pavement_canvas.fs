#version 120

#include "pavement_canvas.h"

#include "common/debug_fragment.h"
#include "common/fog.h"
#include "common/fragment.h"
#include "common/los_fragment.h"
#include "common/shading.h"
#include "common/shadows_fragment.h"

#if USE_TRIPLANAR
vec4 triplanar(sampler2D tex, vec3 wpos)
{
	float tighten = 0.4679;

	vec3 blending = abs(normalize(v_normal)) - tighten;
	blending = max(blending, 0.0);

	blending /= vec3(blending.x + blending.y + blending.z);

	vec3 signedBlending = sign(v_normal) * blending;

	vec3 coords = wpos;
	coords.xyz /= 32.0;    // Ugh.

	vec4 col1 = SAMPLE_2D(tex, coords.yz);
	vec4 col2 = SAMPLE_2D(tex, coords.zx);
	vec4 col3 = SAMPLE_2D(tex, coords.yx);

	vec4 colBlended = col1 * blending.x + col2 * blending.y + col3 * blending.z;

	return colBlended;
}

vec4 triplanarNormals(sampler2D tex, vec3 wpos)
{
	float tighten = 0.4679;

	vec3 blending = abs(normalize(v_normal)) - tighten;
	blending = max(blending, 0.0);

	blending /= vec3(blending.x + blending.y + blending.z);

	vec3 signedBlending = sign(v_normal) * blending;

	vec3 coords = wpos;
	coords.xyz /= 32.0;    // Ugh.

	vec4 col1 = SAMPLE_2D(tex, coords.yz).xyzw;
	col1.y = 1.0 - col1.y;
	vec4 col2 = SAMPLE_2D(tex, coords.zx).yxzw;
	col2.y = 1.0 - col2.y;
	vec4 col3 = SAMPLE_2D(tex, coords.yx).yxzw;
	col3.y = 1.0 - col3.y;

	vec4 colBlended = col1 * blending.x + col2 * blending.y + col3 * blending.z;

	return colBlended;
}
#endif


// Coverage bits are transported as exact 24-bit integers in the decal color.
float coverageBit(vec2 p)
{
  if (p.x < 0.0 || p.y < 0.0 || p.x > 6.0 || p.y > 6.0) return 0.0;
  float index = p.y * 7.0 + p.x;
  float word = floor((index < 24.0 ? shadingColor.r : index < 48.0 ? shadingColor.g : shadingColor.b) * 512.0 + 0.1);
  return mod(floor(word / exp2(mod(index, 24.0))), 2.0);
}
float coverage(vec2 p)
{
  vec2 q = floor(p), f = fract(p);
  return mix(mix(coverageBit(q), coverageBit(q + vec2(1.0, 0.0)), f.x),
    mix(coverageBit(q + vec2(0.0, 1.0)), coverageBit(q + vec2(1.0)), f.x), f.y);
}
float brushAlpha(vec2 uv)
{
  vec2 p = vec2(1.0 - uv.x, uv.y) * 5.0 + 0.5;
  float softness = mod(floor(shadingColor.b * 512.0 / 64.0), 32.0) / 31.0;
  float radius = softness * 0.45;
  float value = 0.0;
  for (int z = -1; z <= 1; ++z)
    for (int x = -1; x <= 1; ++x)
    {
      float weight = (x == 0 ? 2.0 : 1.0) * (z == 0 ? 2.0 : 1.0);
      value += coverage(p + vec2(float(x), float(z)) * radius) * weight / 16.0;
    }
  float edge = mix(0.025, 0.5, softness);
  return smoothstep(0.5 - edge, 0.5 + edge, value);
}

void main()
{
  if (v_tex.x < 0.0 || v_tex.x > 1.0 || v_tex.y < 0.0 || v_tex.y > 1.0) discard;
  float alpha = brushAlpha(v_tex);
  if (alpha < 0.002) discard;
  vec2 world = (v_los - vec2(losTransform.y)) / max(losTransform.x, 0.000001);
  float angle = mod(floor(shadingColor.b * 512.0 / 2.0), 32.0) * 0.2617993878;
  vec2 textureUV = fract(vec2(world.x * cos(angle) - world.y * sin(angle),
    -world.x * sin(angle) - world.y * cos(angle)) / 6.5);

  vec4 tex = SAMPLE_2D(GET_DRAW_TEXTURE_2D(canvasTex), textureUV);

  vec3 texdiffuse = tex.rgb;

  #if USE_SPECULAR_MAP || USE_NORMAL_MAP
    vec3 normal = v_normal;
  #endif

  #if USE_NORMAL_MAP
    mat3 tbn = mat3(v_tangent, v_bitangent, v_normal);
    #if USE_TRIPLANAR
      vec3 ntex = triplanarNormals(GET_DRAW_TEXTURE_2D(normTex), textureUV).rgb;
    #else
      vec3 ntex = SAMPLE_2D(GET_DRAW_TEXTURE_2D(normTex), textureUV).rgb;
    #endif
    normal = calculateNormal(normal, ntex, tbn, effectSettings.x);
    vec3 sundiffuse = max(dot(-sunDir, normal), 0.0) * sunColor;
  #else
    vec3 sundiffuse = v_lighting;
  #endif

  vec3 specular = vec3(0.0);
  float emissionWeight = 0.0;
  #if USE_SPECULAR_MAP
    #if USE_TRIPLANAR
      vec4 s = triplanar(GET_DRAW_TEXTURE_2D(specTex), textureUV);
    #else
      vec4 s = SAMPLE_2D(GET_DRAW_TEXTURE_2D(specTex), textureUV);
    #endif
    vec3 specCol = s.rgb;
    float specPow = effectSettings.y;
    specular = calculateSpecular(normal, normalize(v_half), sunColor, specCol, specPow);
    emissionWeight = s.a;
  #endif

  vec3 color = calculateShading(texdiffuse, sundiffuse, specular, ambient, getShadowOnLandscape(), 1.0);

  #if USE_SPECULAR_MAP && USE_SELF_LIGHT
    color = mix(texdiffuse, color, emissionWeight);
  #endif

  color = applyFog(color, fogColor, fogParams);

#if !IGNORE_LOS
  color *= getLOS(GET_DRAW_TEXTURE_2D(losTex), v_los);
#endif

  #if DECAL
    if (mod(floor(shadingColor.b * 512.0 / 2048.0), 2.0) > 0.5)
      color = mix(color, vec3(1.0, 0.23, 0.07), 0.6);
    if (mod(floor(shadingColor.b * 512.0 / 4096.0), 2.0) > 0.5)
    {
      if (mod(floor(shadingColor.b * 512.0 / 2048.0), 2.0) < 0.5)
        color = mix(color, vec3(0.1, 0.85, 1.0), 0.7);
      alpha *= 0.65;
    }
  #endif

  OUTPUT_FRAGMENT_SINGLE_COLOR(vec4(applyDebugColor(color, 1.0, 1.0, 0.0), alpha));
}
