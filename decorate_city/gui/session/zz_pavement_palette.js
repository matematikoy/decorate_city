/** Persistent ground-paint palette. Only network commands change the map. */
var g_PavementPalette = {
	"catalog": Engine.ReadJSONFile("simulation/data/pavements/catalog.json"),
	"template": "structures/athen/paviment", "shape": "round", "size": 1,
	"softness": 0.5, "rotation": 0, "tool": "paint", "page": 0,
	"active": false, "minimized": false, "entities": [], "selected": [],
	"lastTick": 0, "revision": -1, "width": 960, "height": 262,
	object(name) { return Engine.GetGUIObjectByName("pave" + name); },
	scale() { return +Engine.ConfigDB_GetValue("user", "gui.scale") || 1; },
	containsPointer(ev)
	{
		const rect = this.object("Window").getComputedSize();
		const x = ev.x / this.scale(), y = ev.y / this.scale();
		return x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
	},
	init()
	{
		if (this.initialized) return;
		this.initialized = true;
		const categories = [["all", "Todas as texturas"], ["path", "Pisos e caminhos"],
			["grass", "Grama"], ["dirt", "Terra"], ["sand", "Areia"], ["rock", "Pedras"],
			["snow", "Neve e gelo"], ["water", "Água e margens"], ["other", "Outras"]];
		const dropdown = this.object("Category");
		dropdown.list = categories.map(item => item[1]);
		dropdown.list_data = categories.map(item => item[0]);
		dropdown.selected = 0;
		dropdown.onSelectionChange = () => this.filter();
		this.object("Search").onTextEdit = () => this.filter();
		for (const [button, action] of [["Minimize", "minimize"], ["Close", "close"],
			["Undo", "undo"], ["Delete", "removeSelected"]])
			this.object(button).onPress = () => this[action]();
		this.object("Previous").onPress = () => this.changePage(-1);
		this.object("Next").onPress = () => this.changePage(1);
		for (const [suffix, tool] of [["Paint", "paint"], ["Erase", "erase"], ["Select", "select"]])
			this.object(suffix).onPress = () => this.setTool(tool);
		for (const shape of ["round", "square"])
			for (let size = 0; size < 5; ++size)
			{
				this.object(shape + "[" + size + "]").onPress = () => {
					this.shape = shape; this.size = size; this.updateControls(); this.preview();
				};
				this.object(shape + "[" + size + "]").tooltip = (shape === "round" ? "Redondo" : "Quadrado") + " — " +
					["Muito pequeno", "Pequeno", "Médio", "Grande", "Muito grande"][size];
				this.object(shape + "Icon[" + size + "]").sprite =
					"stretched:session/pavement_brush/" + shape + size + ".png";
			}
		const softness = this.object("Softness");
		softness.min_value = 0; softness.max_value = 1; softness.value = this.softness;
		softness.onValueChange = () => { this.softness = softness.value; this.updateControls(); this.preview(); };
		this.filtered = this.catalog;
		this.render();
	},
	open()
	{
		this.init();
		const villagers = g_Selection.toList().filter(entity =>
			GetEntityState(entity)?.player === Engine.GetPlayerID() &&
			Engine.GuiInterfaceCall("GetAllBuildableEntities", { "entities": [entity] }).includes(PavementBrush.base));
		if (!villagers.length) return;
		this.entities = villagers;
		placementSupport.Reset(); inputState = INPUT_NORMAL;
		this.active = true; this.minimized = false; this.points = undefined;
		this.object("Window").hidden = false; this.object("Body").hidden = false;
		this.object("Minimize").caption = "−";
		if (this.left === undefined)
		{
			const root = this.object("Root").getComputedSize();
			this.left = Math.max(8, (root.right - this.width) / 2);
			this.top = Math.max(46, root.bottom - this.height - 245);
		}
		this.move(this.left, this.top);
		Engine.PostNetworkCommand({ "type": "pavement-prepare", "entities": this.entities });
		this.lastTick = 0; this.tick();
	},
	close()
	{
		this.active = false;
		this.points = this.box = this.position = this.windowDrag = undefined;
		this.selected = [];
		this.updateControls();
		this.object("Window").hidden = true;
		Engine.GetGUIObjectByName("bandbox").hidden = true;
		Engine.GuiInterfaceCall("PavementPreview", {});
		inputState = INPUT_NORMAL;
	},
	minimize()
	{
		this.minimized = !this.minimized;
		this.object("Body").hidden = this.minimized;
		this.object("Minimize").caption = this.minimized ? "+" : "−";
		this.move(this.left, this.top);
	},
	move(left, top)
	{
		const root = this.object("Root").getComputedSize();
		this.left = Math.max(0, Math.min(left, root.right - this.width));
		this.top = Math.max(0, Math.min(top, root.bottom - (this.minimized ? 30 : this.height)));
		this.object("Window").size = this.left + " " + this.top + " " + (this.left + this.width) + " " +
			(this.top + (this.minimized ? 30 : this.height));
	},
	filter()
	{
		const dropdown = this.object("Category");
		const category = dropdown.list_data[dropdown.selected];
		const search = this.object("Search").caption.toLowerCase().trim();
		this.filtered = this.catalog.filter(item => (category === "all" || item.category === category) &&
			[item.name, item.group, item.source || ""].join(" ").toLowerCase().includes(search));
		this.page = 0; this.render();
	},
	changePage(delta)
	{
		this.page = Math.max(0, Math.min(this.page + delta, Math.ceil(this.filtered.length / 18) - 1));
		this.render();
	},
	render()
	{
		for (let i = 0; i < 18; ++i)
		{
			const item = this.filtered[this.page * 18 + i];
			const button = this.object("Texture[" + i + "]");
			button.hidden = !item;
			if (!item) continue;
			button.tooltip = item.name + "\n" + item.group;
			button.onPress = () => { this.template = item.template; this.setTool("paint"); this.render(); };
			this.object("TextureImage[" + i + "]").sprite = "stretched:" + item.icon;
			this.object("TextureSelected[" + i + "]").hidden = item.template !== this.template;
		}
		this.object("Page").caption = (this.page + 1) + " / " + Math.max(1, Math.ceil(this.filtered.length / 18));
		this.object("Previous").enabled = this.page > 0;
		this.object("Next").enabled = (this.page + 1) * 18 < this.filtered.length;
		this.object("Count").caption = this.filtered.length + " texturas";
		this.object("Empty").hidden = !!this.filtered.length;
		this.updateControls();
	},
	updateControls()
	{
		for (const [suffix, tool] of [["Paint", "paint"], ["Erase", "erase"], ["Select", "select"]])
			this.object(suffix).caption = (tool === this.tool ? "[color=\"130 240 130\"]" : "") +
				({ "paint": "Pintar", "erase": "Borracha", "select": "Selecionar" })[tool] +
				(tool === this.tool ? "[/color]" : "");
		for (const shape of ["round", "square"])
			for (let i = 0; i < 5; ++i)
				this.object(shape + "Selected[" + i + "]").hidden = shape !== this.shape || i !== this.size;
		this.object("SoftnessValue").caption = Math.round(this.softness * 100) + "%";
		this.object("Title").caption = "Pintura de chão  •  " +
			(this.catalog.find(item => item.template === this.template)?.name || "Pavimento");
		this.object("Delete").enabled = !!this.selected.length && this.tool === "select";
	},
	setTool(tool)
	{
		this.points = this.box = undefined; this.tool = tool;
		if (tool !== "select") this.selected = [];
		this.updateControls(); this.preview();
	},
	command()
	{
		return { "template": this.template, "entities": this.entities, "tool": this.tool,
			"shape": this.shape, "size": this.size, "softness": this.softness,
			"rotation": this.rotation, "points": this.points || (this.position ? [this.position] : []) };
	},
	preview()
	{
		if (!this.active) return;
		if (this.tool === "select")
		{
			Engine.GuiInterfaceCall("PavementPreview", { "tool": "select", "keys": this.selected });
			this.object("Status").caption = this.selected.length ?
				this.selected.length + " áreas selecionadas — Delete para apagar; Desfazer para recuperar." :
				"Clique ou arraste para selecionar somente a pintura de chão que pertence a você.";
			return;
		}
		if (!this.points && !this.position)
		{
			Engine.GuiInterfaceCall("PavementPreview", {});
			this.object("Status").caption = "Escolha uma textura, o formato e o tamanho. Arraste no terreno para " +
				(this.tool === "erase" ? "apagar." : "pintar.");
			return;
		}
		const preview = Engine.GuiInterfaceCall("PavementPreview", this.command());
		this.object("Status").caption = this.tool === "erase" ?
			"Arraste para apagar sob o pincel • Rotação: " + this.rotation * 15 + "° • Desfazer recupera o último traço." :
			"Arraste para pintar • " + (preview.cost.stone || 0) + " de pedra • Rotação do pincel: " + this.rotation * 15 + "° • " +
			(preview.valid ? "Solte para aplicar." : "Área inválida, recursos insuficientes ou aldeão indisponível.");
	},
	append(point)
	{
		const previous = this.points[this.points.length - 1];
		if (Math.hypot(point.x - previous.x, point.z - previous.z) >= PavementBrush.unit * 0.5)
		{
			if (this.points.length < 256) this.points.push(point);
			else this.points[this.points.length - 1] = point;
		}
	},
	finish()
	{
		Engine.PostNetworkCommand(Object.assign({ "type": "pavement-stroke" }, this.command()));
		this.points = undefined;
		Engine.GuiInterfaceCall("PavementPreview", {});
		this.lastTick = 0;
	},
	undo()
	{
		Engine.PostNetworkCommand({ "type": "pavement-undo" });
		this.selected = []; this.updateControls(); this.lastTick = 0;
	},
	removeSelected()
	{
		if (this.tool !== "select" || !this.selected.length) return;
		Engine.PostNetworkCommand({ "type": "pavement-delete", "keys": this.selected });
		this.selected = []; this.updateControls(); this.preview();
	},
	tick()
	{
		if (!this.active || Date.now() - this.lastTick < 250) return;
		this.lastTick = Date.now();
		const state = Engine.GuiInterfaceCall("PavementState", { "entities": this.entities });
		this.object("Undo").enabled = !!state.undo;
		if (state.revision !== this.revision)
		{
			this.revision = state.revision;
			if (!mouseIsOverObject || this.tool === "select") this.preview();
		}
		if (!state.villager && this.tool === "paint")
			this.object("Status").caption = "Selecione um aldeão ou uma aldeã e reabra a paleta para pintar.";
	},
	input(ev, hovered)
	{
		if (!this.active) return undefined;
		if (ev.type === "hotkeydown")
		{
			if (ev.hotkey === "session.kill") { this.removeSelected(); return true; }
			if (ev.hotkey === "cancel")
			{
				if (this.points || this.box)
				{
					this.points = this.box = undefined;
					Engine.GetGUIObjectByName("bandbox").hidden = true; this.preview();
				}
				else this.close();
				return true;
			}
			if (ev.hotkey === "session.rotate.cw" || ev.hotkey === "session.rotate.ccw")
			{
				this.rotation = (this.rotation + (ev.hotkey === "session.rotate.cw" ? 1 : 23)) % 24;
				this.preview(); return true;
			}
		}
		if (!["mousemotion", "mousebuttondown", "mousebuttonup"].includes(ev.type)) return undefined;
		const overPalette = this.containsPointer(ev);
		mouseX = ev.x; mouseY = ev.y; mouseIsOverObject = overPalette || hovered != null;
		const x = ev.x / this.scale(), y = ev.y / this.scale();
		if (this.windowDrag)
		{
			if (ev.type === "mousemotion") this.move(x - this.windowDrag.x, y - this.windowDrag.y);
			if (ev.type === "mousebuttonup" && ev.button === SDL_BUTTON_LEFT) this.windowDrag = undefined;
			return true;
		}
		if (ev.type === "mousebuttondown" && ev.button === SDL_BUTTON_LEFT &&
			x >= this.left && x < this.left + this.width - 70 && y >= this.top && y < this.top + 30)
		{
			this.windowDrag = { "x": x - this.left, "y": y - this.top }; return true;
		}
		if ((overPalette || hovered) && !this.points && !this.box)
		{
			if (this.tool !== "select") Engine.GuiInterfaceCall("PavementPreview", {});
			this.position = undefined;
			return undefined;
		}
		if ((overPalette || hovered) && this.points)
		{
			this.finish();
			this.position = undefined;
			return true;
		}
		if (overPalette && this.box)
		{
			this.box = this.position = undefined;
			Engine.GetGUIObjectByName("bandbox").hidden = true;
			this.preview(); return true;
		}
		if (ev.type === "mousebuttondown" && ev.button === SDL_BUTTON_RIGHT)
		{
			this.points = this.box = undefined;
			Engine.GetGUIObjectByName("bandbox").hidden = true; this.preview(); return true;
		}
		const point = Engine.GetTerrainAtScreenPoint(ev.x, ev.y);
		this.position = { "x": point.x, "z": point.z };
		if (ev.type === "mousebuttondown" && ev.button === SDL_BUTTON_LEFT)
		{
			if (this.tool === "select") this.box = { "point": this.position, "x": x, "y": y };
			else this.points = [this.position];
			this.preview(); return true;
		}
		if (ev.type === "mousemotion")
		{
			if (this.points) this.append(this.position);
			if (this.box)
			{
				const bandbox = Engine.GetGUIObjectByName("bandbox"); bandbox.hidden = false;
				bandbox.size = Math.min(x, this.box.x) + " " + Math.min(y, this.box.y) + " " +
					Math.max(x, this.box.x) + " " + Math.max(y, this.box.y);
			}
			else this.preview();
			return true;
		}
		if (ev.type === "mousebuttonup" && ev.button === SDL_BUTTON_LEFT)
		{
			if (this.points) { this.append(this.position); this.finish(); }
			if (this.box)
			{
				const left = Math.min(x, this.box.x) * this.scale(), right = Math.max(x, this.box.x) * this.scale();
				const top = Math.min(y, this.box.y) * this.scale(), bottom = Math.max(y, this.box.y) * this.scale();
				const polygon = [[left, top], [right, top], [right, bottom], [left, bottom]].map(p => {
					const world = Engine.GetTerrainAtScreenPoint(p[0], p[1]);
					return { "x": world.x, "z": world.z };
				});
				this.selected = Engine.GuiInterfaceCall("PavementSelect", { "start": this.box.point, "end": this.position,
					"polygon": polygon, "click": right - left < 4 && bottom - top < 4 });
				this.box = undefined; Engine.GetGUIObjectByName("bandbox").hidden = true;
				this.updateControls(); this.preview();
			}
			return true;
		}
		return ev.button === SDL_BUTTON_LEFT || ev.button === SDL_BUTTON_RIGHT ? true : undefined;
	}
};

{
	const originalStart = startBuildingPlacement;
	startBuildingPlacement = function(template, playerState) {
		if (PavementBrush.isSource(template))
		{
			if (template !== PavementBrush.base) g_PavementPalette.template = template;
			g_PavementPalette.open(); return;
		}
		if (g_PavementPalette.active) g_PavementPalette.close();
		return originalStart(template, playerState);
	};
	const originalBefore = handleInputBeforeGui;
	handleInputBeforeGui = function(ev, hoveredObject) {
		g_PavementPalette.pointerHandledBefore = false;
		const handled = g_PavementPalette.input(ev, hoveredObject);
		if (g_PavementPalette.active &&
			(ev.type === "mousemotion" || ev.type === "mousebuttonup"))
		{
			// CGUI updates its cached cursor, mouse buttons and widget hover here.
			// Consuming motion before CGUI leaves FindObjectUnderMouse stuck on
			// the previous world position, so every subsequent palette click paints.
			g_PavementPalette.pointerHandledBefore = handled === true;
			return false;
		}
		return handled === undefined ? originalBefore(ev, hoveredObject) : handled;
	};
	const originalAfter = handleInputAfterGui;
	handleInputAfterGui = function(ev) {
		if (g_PavementPalette.active &&
			["mousemotion", "mousebuttondown", "mousebuttonup"].includes(ev.type))
		{
			if (g_PavementPalette.pointerHandledBefore || g_PavementPalette.containsPointer(ev))
				return true;
			// Native widgets have now received the event with the current cursor.
			// An unconsumed button event belongs to the world, even if the before
			// handler was given a stale hover object from the previous position.
			if (ev.type !== "mousemotion")
			{
				const handled = g_PavementPalette.input(ev, null);
				if (handled !== undefined) return handled;
			}
			return true;
		}
		return originalAfter(ev);
	};
	const originalTick = onTick;
	onTick = function() { originalTick(); g_PavementPalette.tick(); };
}
