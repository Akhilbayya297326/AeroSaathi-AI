export const missions = [
  {
    id: "errands",
    name: "One trip, two errands",
    description:
      "Combine two nearby errands into one outing and count the completed trip.",
    icon: "route",
  },
  {
    id: "idle",
    name: "Idle-free pickup",
    description: "Switch the engine off while safely parked during a pickup.",
    icon: "car",
  },
  {
    id: "transit",
    name: "Take public transport",
    description:
      "Replace one private vehicle journey with an available bus or metro trip.",
    icon: "train",
  },
] as const;
