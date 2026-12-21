export type Headline = { text: string; bps: number };

export const HEADLINES: Headline[] = [
  { text: "Cold snap empties Chicago freezers", bps: 900 },
  { text: "Record hog count, cold storage overflows", bps: -1100 },
  { text: "Diner chain doubles its bacon order", bps: 400 },
  { text: "TV doctor tells America to skip breakfast", bps: -500 },
  { text: "Crop report leaks early, shorts scramble", bps: 1500 },
  { text: "Big packer dumps inventory at the open", bps: -1800 },
  { text: "Sunny barbecue weekend in the forecast", bps: 250 },
  { text: "Truckers back on the road, supply flows again", bps: -300 },
  { text: "Exports to Japan beat every estimate", bps: 700 },
  { text: "Feed gets cheap, farmers raise more hogs", bps: -700 },
  { text: "Rumor says a big fund is cornering bellies", bps: 1200 },
  { text: "Exchange raises margins, longs bail out", bps: -1300 },
  { text: "Bacon soda becomes a summer hit", bps: 150 },
  { text: "Meatless week trends in New York", bps: -200 },
  { text: "Freezer blackout across three states", bps: 2200 },
  { text: "Government releases its belly reserve", bps: -2500 },
];

export const headline = (id: number): Headline => HEADLINES[id] ?? { text: "Quiet tape", bps: 0 };
