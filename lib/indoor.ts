export const epaPM =
  "https://www.epa.gov/indoor-air-quality-iaq/sources-indoor-particulate-matter-pm";
export const epaAir =
  "https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality";
export const whoFuel = "https://www.who.int/publications/i/item/9789240070202";
export type IndoorInput = {
  fuel: string;
  exhaust: boolean;
  smoke: boolean;
  incense: boolean;
  sweeping: boolean;
  windows: boolean;
  budget: number;
};
export const initialIndoor: IndoorInput = {
  fuel: "Gas",
  exhaust: false,
  smoke: false,
  incense: true,
  sweeping: true,
  windows: true,
  budget: 0,
};
export function indoorAdvice(i: IndoorInput, aqi: number) {
  const actions: {
    title: string;
    text: string;
    source: string;
    cost: string;
  }[] = [];
  const add = (title: string, text: string, source = epaPM, cost = "₹0") =>
    actions.push({ title, text, source, cost });
  if (i.smoke)
    add(
      "Keep tobacco smoke outdoors",
      "Ask visitors and household members to smoke outside, away from openings.",
    );
  if (i.fuel === "Wood or charcoal")
    add(
      "Prioritize cleaner cooking fuel",
      "Where available, switch from solid fuels to a cleaner cooking option. Check local subsidy eligibility.",
      whoFuel,
      "Cost varies",
    );
  if (i.incense)
    add(
      "Pause indoor burning",
      "Skip incense and candles during this period to remove a source of fine particles.",
    );
  if (i.fuel !== "No indoor cooking")
    add(
      i.exhaust ? "Use the vented hood while cooking" : "Reduce smoky cooking",
      "Use an externally vented hood if available and favor lower-smoke cooking methods.",
      epaAir,
    );
  if (i.sweeping)
    add(
      "Damp-dust hard surfaces",
      "Use a damp cloth or mop to limit the dust stirred back into the room.",
    );
  if (i.windows)
    add(
      aqi > 100
        ? "Choose ventilation times carefully"
        : "Check outdoor air before airing rooms",
      aqi > 100
        ? "Outdoor pollution is elevated. Look for a cleaner period to air rooms while maintaining necessary cooking exhaust."
        : "Check local outdoor conditions before opening windows.",
      epaAir,
    );
  if (i.budget >= 500)
    add(
      "Compare filter replacement costs",
      "If you already have a compatible filter unit, check its maintenance instructions and replacement cost against your budget.",
      epaAir,
      "Check price",
    );
  if (!actions.length)
    add(
      "Keep checking indoor sources",
      "Keep combustion and dust sources low and review your room when household habits change.",
      epaAir,
    );
  return actions;
}
