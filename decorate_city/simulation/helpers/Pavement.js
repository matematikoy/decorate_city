/**
 * Choose exposed tile edges in actor UV space, or an irregular paint mask.
 * The same function drives placement previews and completed floors.
 */
function GetPavementVariant(mode, point, angle, neighbours, spacing = 6.5)
{
	if (mode === "paint")
	{
		const seed = Math.round(point.x * 17 + point.z * 29);
		return "paint" + ((seed % 3 + 3) % 3);
	}

	let edges = 15;
	// Position renders actors with an additional half turn (CCmpPosition).
	// Match the decal's UV orientation when choosing the exposed mask sides.
	const cosine = Math.cos(angle + Math.PI);
	const sine = Math.sin(angle + Math.PI);
	for (const neighbour of neighbours)
	{
		const difference = neighbour.angle - angle;
		if (Math.abs(Math.atan2(Math.sin(difference), Math.cos(difference))) > 0.01)
			continue;
		const dx = neighbour.x - point.x;
		const dz = neighbour.z - point.z;
		const localX = dx * cosine - dz * sine;
		const localZ = dx * sine + dz * cosine;
		if (Math.abs(localZ) < 0.08 && Math.abs(Math.abs(localX) - spacing) < 0.08)
			edges &= localX < 0 ? ~1 : ~2;
		if (Math.abs(localX) < 0.08 && Math.abs(Math.abs(localZ) - spacing) < 0.08)
			edges &= localZ > 0 ? ~4 : ~8;
	}
	return "edges" + edges;
}
Engine.RegisterGlobal("GetPavementVariant", GetPavementVariant);
