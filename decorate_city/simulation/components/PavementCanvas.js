/** Authoritative decoration coverage. Changes arrive only through network commands. */
function PavementCanvas() {}

PavementCanvas.prototype.Schema = "<empty/>";

PavementCanvas.prototype.Init = function()
{
	this.records = {};
	this.renders = {};
	this.history = {};
	this.revision = 0;
	this.sources = {};
	for (const item of Engine.ReadJSONFile("simulation/data/pavements/catalog.json"))
		this.sources[item.template] = true;
};

PavementCanvas.prototype.HasVillager = function(player, entities)
{
	return Array.isArray(entities) && entities.slice(0, 200).some(entity =>
		Engine.QueryInterface(entity, IID_Ownership)?.GetOwner() === player &&
		Engine.QueryInterface(entity, IID_Builder)?.GetEntitiesList().includes(PavementBrush.base));
};

PavementCanvas.prototype.MakeEntity = function(record, local = false)
{
	const entity = (local ? Engine.AddLocalEntity : Engine.AddEntity)(
		(local ? "preview|" : "") + PavementBrush.cellTemplate(record.source));
	if (entity === INVALID_ENTITY)
		return entity;
	Engine.QueryInterface(entity, IID_Position).JumpTo(
		(record.cx + 0.5) * PavementBrush.cell, (record.cz + 0.5) * PavementBrush.cell);
	Engine.QueryInterface(entity, IID_Position).SetYRotation(0);
	Engine.QueryInterface(entity, IID_Ownership).SetOwner(record.owner);
	return entity;
};

PavementCanvas.prototype.Plan = function(player, cmd)
{
	const settings = PavementBrush.normalize(cmd);
	if (!settings || player <= 0 || !["paint", "erase"].includes(cmd.tool) ||
		cmd.tool !== "erase" && !this.HasVillager(player, cmd.entities) ||
		(cmd.tool !== "erase" && !this.sources[cmd.template]))
		return undefined;
	const raster = PavementBrush.raster(settings);
	if (Object.keys(raster).length > 2048)
		return undefined;
	const records = Object.assign({}, this.records);
	const changes = {};
	const save = (key, record) => {
		changes[key] = record;
		if (record?.mask) records[key] = record;
		else delete records[key];
	};
	// Overpainting replaces only the covered pixels, including a different texture.
	for (const key in this.records)
	{
		const record = this.records[key];
		const dab = raster[record.cx + "," + record.cz];
		if (record.owner !== player || !dab || cmd.tool !== "erase" &&
			record.source === cmd.template && record.rotation === settings.rotation)
			continue;
		const mask = record.mask & ~dab;
		if (mask !== record.mask)
			save(key, mask ? Object.assign({}, record, { "mask": mask }) : null);
	}
	if (cmd.tool === "erase")
	{
		const layers = new Set(Object.keys(changes).map(key => PavementBrush.layer(this.records[key])));
		for (const key in records)
			if (layers.has(PavementBrush.layer(records[key])) && records[key].softness !== settings.softness)
				save(key, Object.assign({}, records[key], { "softness": settings.softness }));
	}
	let added = 0;
	if (cmd.tool !== "erase")
	{
		const layer = { "owner": player, "source": cmd.template, "rotation": settings.rotation,
			"softness": settings.softness };
		for (const coordinate in raster)
		{
			const [cx, cz] = coordinate.split(",").map(Number);
			const record = Object.assign({}, layer, { "cx": cx, "cz": cz });
			const key = PavementBrush.key(record);
			const previous = this.records[key]?.mask || 0;
			record.mask = previous | raster[coordinate];
			added += PavementBrush.count(record.mask & ~previous);
			if (record.mask !== previous || this.records[key]?.softness !== settings.softness)
				save(key, record);
		}
		// A shared feather width keeps the contour seamless between separate strokes.
		for (const key in records)
			if (PavementBrush.layer(records[key]) === PavementBrush.layer(layer) &&
				records[key].softness !== settings.softness)
				save(key, Object.assign({}, records[key], { "softness": settings.softness }));
	}
	const template = cmd.tool === "erase" ? undefined :
		Engine.QueryInterface(SYSTEM_ENTITY, IID_TemplateManager).GetTemplate(cmd.template);
	const cost = {};
	for (const resource in template?.Cost?.Resources || {})
	{
		const amount = ApplyValueModificationsToTemplate("Cost/Resources/" + resource,
			+template.Cost.Resources[resource], player, template);
		if (amount)
			cost[resource] = Math.ceil(amount * added / 100 - 1e-8);
	}
	return { "records": records, "changes": changes, "cost": cost, "tool": cmd.tool,
		"count": Object.keys(changes).length };
};

PavementCanvas.prototype.RenderPlan = function(records, changes)
{
	const affected = {};
	for (const key in changes)
	{
		const record = changes[key] || this.records[key];
		if (!record)
			continue;
		for (let z = -1; z <= 1; ++z)
			for (let x = -1; x <= 1; ++x)
			{
				const neighbour = Object.assign({}, record, { "cx": record.cx + x, "cz": record.cz + z });
				const neighbourKey = PavementBrush.key(neighbour);
				const own = records[neighbourKey];
				// Empty halo cells need the same softness as the nearest painted core.
				affected[neighbourKey] = own || neighbour;
			}
	}
	return affected;
};

PavementCanvas.prototype.Refresh = function(affected)
{
	for (const key in affected)
	{
		const record = affected[key];
		const rgba = PavementBrush.encode(record, this.records);
		let entity = this.renders[key];
		if (!rgba)
		{
			if (entity) Engine.DestroyEntity(entity);
			delete this.renders[key];
			continue;
		}
		if (!entity || !Engine.QueryInterface(entity, IID_Position))
			entity = this.renders[key] = this.MakeEntity(record);
		Engine.QueryInterface(entity, IID_Visual)?.SetShadingColor(...rgba);
	}
	++this.revision;
};

PavementCanvas.prototype.Apply = function(player, plan)
{
	if (!plan?.count)
		return false;
	const previous = {};
	for (const key in plan.changes)
		previous[key] = this.records[key] || null;
	const affected = this.RenderPlan(plan.records, plan.changes);
	this.records = plan.records;
	this.Refresh(affected);
	const history = this.history[player] || (this.history[player] = []);
	history.push({ "records": previous, "cost": plan.cost });
	if (history.length > 10) history.shift();
	return true;
};

PavementCanvas.prototype.Stroke = function(player, cmd)
{
	const plan = this.Plan(player, cmd);
	if (!plan?.count)
		return false;
	if (cmd.tool !== "erase")
	{
		// Use the native land, visibility and territory checks, including mod rules.
		for (const key in plan.changes)
		{
			const record = plan.changes[key];
			if (!record || record.source !== cmd.template ||
				!(record.mask & ~(this.records[key]?.mask || 0)))
				continue;
			const entity = this.MakeEntity(record);
			const valid = Engine.QueryInterface(entity, IID_BuildRestrictions)?.CheckPlacement().success;
			Engine.DestroyEntity(entity);
			if (!valid)
			{
				this.Notify(player, "Não é possível pintar toda a área: verifique o terreno e o território.");
				return false;
			}
		}
		if (!QueryPlayerIDInterface(player).TrySubtractResources(plan.cost))
			return false;
	}
	return this.Apply(player, plan);
};

PavementCanvas.prototype.Delete = function(player, keys)
{
	if (!Array.isArray(keys) || keys.length > 4096)
		return false;
	const changes = {}, records = Object.assign({}, this.records);
	for (const key of keys)
		if (records[key]?.owner === player)
		{
			changes[key] = null;
			delete records[key];
		}
	return this.Apply(player, { "records": records, "changes": changes, "cost": {},
		"count": Object.keys(changes).length });
};

PavementCanvas.prototype.Undo = function(player)
{
	const item = this.history[player]?.pop();
	if (!item)
		return false;
	const records = Object.assign({}, this.records);
	for (const key in item.records)
		if (item.records[key]) records[key] = item.records[key];
		else delete records[key];
	const affected = this.RenderPlan(records, item.records);
	this.records = records;
	this.Refresh(affected);
	QueryPlayerIDInterface(player).RefundResources(item.cost);
	return true;
};

PavementCanvas.prototype.Notify = function(player, message)
{
	Engine.QueryInterface(SYSTEM_ENTITY, IID_GuiInterface).PushNotification({
		"players": [player], "type": "text", "message": message });
};

/** Convert existing decoration entities once the player opens the editor.
 * Foundations remain ordinary construction orders until they are completed. */
PavementCanvas.prototype.Prepare = function(player, entities)
{
	if (!this.HasVillager(player, entities))
		return;
	const templates = Engine.QueryInterface(SYSTEM_ENTITY, IID_TemplateManager);
	const changes = {};
	for (const entity of Engine.QueryInterface(SYSTEM_ENTITY, IID_RangeManager).GetEntitiesByPlayer(player))
	{
		const source = templates.GetCurrentTemplateName(entity);
		if (!this.sources[source])
			continue;
		const position = Engine.QueryInterface(entity, IID_Position);
		if (!position?.IsInWorld())
			continue;
		const p = position.GetPosition2D(), angle = position.GetRotation().y;
		const record = { "owner": player, "source": source,
			"rotation": ((Math.round(angle * 12 / Math.PI) % 24) + 24) % 24, "softness": 16 };
		const paint = Engine.QueryInterface(entity, IID_Pavement)?.template.Mode === "paint";
		const raster = PavementBrush.raster({ "points": [{ "x": p.x, "z": p.y }],
			"size": paint ? 6.5 : 9.2, "shape": paint ? "round" : "square" });
		for (const coordinate in raster)
		{
			const [cx, cz] = coordinate.split(",").map(Number);
			let mask = raster[coordinate];
			if (!paint)
				for (let bit = 0; bit < 25; ++bit)
				{
					const dx = (cx * 5 + bit % 5 + 0.5) * PavementBrush.unit - p.x;
					const dz = (cz * 5 + Math.floor(bit / 5) + 0.5) * PavementBrush.unit - p.y;
					if (Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle)) > 3.25 ||
						Math.abs(dx * Math.sin(angle) + dz * Math.cos(angle)) > 3.25)
						mask &= ~(1 << bit);
				}
			if (!mask) continue;
			const next = Object.assign({}, record, { "cx": cx, "cz": cz });
			const key = PavementBrush.key(next);
			next.mask = mask | (this.records[key]?.mask || 0);
			changes[key] = this.records[key] = next;
		}
		Engine.DestroyEntity(entity);
	}
	if (Object.keys(changes).length)
		this.Refresh(this.RenderPlan(this.records, changes));
};

Engine.RegisterSystemComponentType(IID_PavementCanvas, "PavementCanvas", PavementCanvas);
