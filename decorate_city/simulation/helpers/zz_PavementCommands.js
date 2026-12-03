g_Commands["pavement-prepare"] = (player, cmd) =>
	Engine.QueryInterface(SYSTEM_ENTITY, IID_PavementCanvas).Prepare(player, cmd.entities);
g_Commands["pavement-stroke"] = (player, cmd) =>
	Engine.QueryInterface(SYSTEM_ENTITY, IID_PavementCanvas).Stroke(player, cmd);
g_Commands["pavement-delete"] = (player, cmd) =>
	Engine.QueryInterface(SYSTEM_ENTITY, IID_PavementCanvas).Delete(player, cmd.keys);
g_Commands["pavement-undo"] = player =>
	Engine.QueryInterface(SYSTEM_ENTITY, IID_PavementCanvas).Undo(player);
