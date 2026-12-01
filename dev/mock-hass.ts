interface MockState {
  entity_id: string;
  state: "open" | "closed" | "opening" | "closing";
  attributes: { friendly_name: string };
}

export function createMockHass(language: string, notify: () => void) {
  const names = language.startsWith("es")
    ? { demo_lawn: "Césped", demo_border: "Borde", demo_beds: "Parterres" }
    : { demo_lawn: "Lawn", demo_border: "Border", demo_beds: "Planting beds" };
  const states: Record<string, MockState> = Object.fromEntries(
    Object.entries(names).map(([id, friendly_name]) => {
      const entity = `valve.${id}`;
      return [entity, { entity_id: entity, state: "closed", attributes: { friendly_name } }];
    }),
  );

  return {
    states,
    language,
    callService: async (domain: string, service: string, data: Record<string, unknown>) => {
      const entity = states[String(data.entity_id)];
      if (!entity || domain !== "valve" || !["open_valve", "close_valve"].includes(service)) {
        throw new Error("Unsupported demo service");
      }
      const open = service === "open_valve";
      entity.state = open ? "opening" : "closing";
      notify();
      await new Promise((resolve) => setTimeout(resolve, 400));
      entity.state = open ? "open" : "closed";
      notify();
    },
    auth: { data: { access_token: "mock" } },
  };
}
