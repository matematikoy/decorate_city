/** Shared, deterministic coverage grid. GUI previews never change simulation state. */
var PavementBrush = {
	"unit": 0.65,
	"cell": 3.25,
	"sizes": [3.25, 6.5, 13, 19.5, 26],
	"base": "structures/athen/paviment",
	"isSource": template => template === "structures/athen/paviment" ||
		typeof template === "string" && template.startsWith("structures/pavements/"),
	"cellTemplate": source => "structures/pavement_cells/" +
		(source === "structures/athen/paviment" ? "original" : source.slice("structures/pavements/".length)),
	"layer": record => [record.owner, record.source, record.rotation].join("|"),
	"key": (record, x = record.cx, z = record.cz) =>
		[record.owner, record.source, record.rotation, x, z].join("|"),
	"count": mask => {
		let count = 0;
		while (mask) { mask &= mask - 1; ++count; }
		return count;
	},
	"normalize": cmd => {
		if (!cmd || !Array.isArray(cmd.points) || !cmd.points.length || cmd.points.length > 256 ||
			!cmd.points.every(p => p && Number.isFinite(p.x) && Number.isFinite(p.z) &&
				Math.abs(p.x) < 10000 && Math.abs(p.z) < 10000))
			return undefined;
		return {
			"points": cmd.points,
			"size": PavementBrush.sizes[Math.max(0, Math.min(4, Math.round(+cmd.size || 0)))],
			"shape": cmd.shape === "square" ? "square" : "round",
			"softness": Math.max(0, Math.min(31, Math.round((+cmd.softness || 0) * 31))),
			"rotation": ((Math.round(+cmd.rotation || 0) % 24) + 24) % 24
		};
	},
	/** A stroke is the swept brush shape, sampled more finely than a coverage pixel. */
	"raster": settings => {
		const cells = {};
		const radius = settings.size / 2;
		const angle = (settings.rotation || 0) * Math.PI / 12;
		const cosine = Math.cos(angle), sine = Math.sin(angle);
		// A turned square extends past the bounds of its unrotated footprint.
		const extent = settings.shape === "round" ? radius :
			radius * (Math.abs(cosine) + Math.abs(sine));
		let samples = 0;
		const dab = point => {
			for (let z = Math.floor((point.z - extent) / PavementBrush.unit);
				z <= Math.floor((point.z + extent) / PavementBrush.unit); ++z)
				for (let x = Math.floor((point.x - extent) / PavementBrush.unit);
					x <= Math.floor((point.x + extent) / PavementBrush.unit); ++x)
				{
					const dx = (x + 0.5) * PavementBrush.unit - point.x;
					const dz = (z + 0.5) * PavementBrush.unit - point.z;
					if (settings.shape === "round" ? dx * dx + dz * dz > radius * radius :
						Math.abs(dx * cosine - dz * sine) > radius + 1e-8 ||
						Math.abs(dx * sine + dz * cosine) > radius + 1e-8)
						continue;
					const cx = Math.floor(x / 5), cz = Math.floor(z / 5);
					const key = cx + "," + cz;
					cells[key] = (cells[key] || 0) | 1 << ((z - cz * 5) * 5 + x - cx * 5);
				}
		};
		dab(settings.points[0]);
		for (let i = 1; i < settings.points.length; ++i)
		{
			const start = settings.points[i - 1], end = settings.points[i];
			const steps = Math.ceil(Math.hypot(end.x - start.x, end.z - start.z) / (PavementBrush.unit * 0.5));
			if (samples + steps > 4096)
				break;
			samples += steps;
			for (let step = 1; step <= steps; ++step)
				dab({ "x": start.x + (end.x - start.x) * step / steps,
					"z": start.z + (end.z - start.z) * step / steps });
		}
		return cells;
	},
	/** 7x7 coverage: 5x5 core plus a shared one-pixel halo.
	 * VisualActor accepts signed fixed RGB and ignores alpha. Scale the 24-bit words
	 * by 1/512 to preserve every bit through both fixed-point and float conversion. */
	"encode": (record, records, invalid = false, highlight = false) => {
		const values = [0, 0, 0];
		for (let z = -1; z < 6; ++z)
			for (let x = -1; x < 6; ++x)
			{
				const dx = Math.floor(x / 5), dz = Math.floor(z / 5);
				const other = records[PavementBrush.key(record, record.cx + dx, record.cz + dz)];
				if (!other || !(other.mask & 1 << ((z - dz * 5) * 5 + x - dx * 5)))
					continue;
				const bit = (z + 1) * 7 + x + 1;
				values[Math.floor(bit / 24)] += 2 ** (bit % 24);
			}
		if (!values.some(Boolean))
			return undefined;
		values[2] += record.rotation * 2 + record.softness * 64 + (invalid ? 2048 : 0) +
			8192 + (highlight ? 4096 : 0);
		return values.map(value => value / 512).concat(1);
	}
};

if (Engine.RegisterGlobal)
	Engine.RegisterGlobal("PavementBrush", PavementBrush);
