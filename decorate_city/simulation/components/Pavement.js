function Pavement() {}

Pavement.prototype.Schema =
	"<element name='Mode'><choice><value>floor</value><value>paint</value></choice></element>";

Pavement.prototype.Init = function()
{
	this.neighbours = [];
	this.refreshNeighbours = false;
};

Pavement.prototype.ScheduleUpdate = function(refreshNeighbours = false)
{
	this.refreshNeighbours = this.refreshNeighbours || refreshNeighbours;
	if (this.updateTimer !== undefined)
		return;
	this.updateTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).SetTimeout(
		this.entity, IID_Pavement, "Update", 0, null);
};

Pavement.prototype.Update = function()
{
	delete this.updateTimer;
	const position = Engine.QueryInterface(this.entity, IID_Position);
	const ownership = Engine.QueryInterface(this.entity, IID_Ownership);
	if (!position?.IsInWorld() || !ownership || ownership.GetOwner() === INVALID_PLAYER)
		return;

	const point = position.GetPosition2D();
	const angle = position.GetRotation().y;
	const manager = Engine.QueryInterface(SYSTEM_ENTITY, IID_TemplateManager);
	const template = manager.GetCurrentTemplateName(this.entity);
	const previousNeighbours = this.neighbours;
	this.neighbours = [];
	const adjacent = [];
	if (this.template.Mode === "floor")
	{
		const nearby = Engine.QueryInterface(SYSTEM_ENTITY, IID_RangeManager).ExecuteQuery(
			this.entity, 0, 6.6, [ownership.GetOwner()], IID_Pavement, false);
		for (const entity of nearby)
		{
			if (manager.GetCurrentTemplateName(entity) !== template)
				continue;
			const neighbour = Engine.QueryInterface(entity, IID_Position);
			if (!neighbour?.IsInWorld())
				continue;
			const location = neighbour.GetPosition2D();
			adjacent.push({ "x": location.x, "z": location.y, "angle": neighbour.GetRotation().y });
			this.neighbours.push(entity);
		}
	}

	const variant = GetPavementVariant(this.template.Mode, { "x": point.x, "z": point.y }, angle, adjacent);
	if (variant !== this.variant)
	{
		this.variant = variant;
		Engine.QueryInterface(this.entity, IID_Visual)?.SetVariant("pavement_edges", variant);
	}

	if (this.refreshNeighbours)
	{
		this.refreshNeighbours = false;
		for (const entity of new Set(previousNeighbours.concat(this.neighbours)))
			Engine.QueryInterface(entity, IID_Pavement)?.ScheduleUpdate();
	}
};

Pavement.prototype.OnPositionChanged = function()
{
	this.ScheduleUpdate(true);
};

Pavement.prototype.OnOwnershipChanged = function()
{
	this.ScheduleUpdate(true);
};

Pavement.prototype.OnDeserialized = function()
{
	this.ScheduleUpdate(true);
};

Pavement.prototype.OnDestroy = function()
{
	for (const entity of this.neighbours)
		Engine.QueryInterface(entity, IID_Pavement)?.ScheduleUpdate();
};
Engine.RegisterComponentType(IID_Pavement, "Pavement", Pavement);
