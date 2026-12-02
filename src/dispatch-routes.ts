import type { RouteId } from "./game/level";

interface DispatchEntry {
  icon: string;
  place: string;
  invitation: string;
  guide: string;
  checkpoint: string;
  objective: [string, string];
  delivered: string;
}

export const DISPATCH: Record<RouteId, DispatchEntry> = {
  morning: {
    icon: "ph-sun-horizon", place: "Sky Islands",
    invitation: "The morning mail is in your hands. Leap between sky islands and ring the delivery bell.",
    guide: "Follow the winged stamps over the gaps. The upper ledges hold extra stamps on the way to the brass bell.",
    checkpoint: "Windmill",
    objective: ["Reach the windmill", "Ring the brass bell"],
    delivered: "Delivery complete!",
  },
  carnival: {
    icon: "ph-mask-happy", place: "Parade Grounds",
    invitation: "The parade is waiting for its mail. Wake the brass band, catch the kites and light the rooftop grandstand.",
    guide: "Earn three booth seals at Cloud Carnival to open the rooftop arch and deliver the parade mail.",
    checkpoint: "Midway",
    objective: ["Earn the three booth seals", "Ring the rooftop bell"],
    delivered: "Parade mail delivered!",
  },
  viaduct: {
    icon: "ph-wind", place: "Glassworks",
    invitation: "The bridge mail travels by skiff. Wait at a mooring or jump for the high stamp line.",
    guide: "The dock markers show where each skiff turns. Ride to the far end for a short crossing, or jump early onto the upper stamp route.",
    checkpoint: "Viaduct",
    objective: ["Cross the first skiff dock", "Cross the far span to the bell"],
    delivered: "Bridge mail delivered!",
  },
  clocktower: {
    icon: "ph-clock", place: "Belfry",
    invitation: "The midnight post is due. Read the clockwork ledges and carry the last letter to the tower bell.",
    guide: "Watch the countdown on the clockwork ledges. A warning means the ledge will withdraw. Wait on a fixed perch for the next opening, then time the transfer from the skiff.",
    checkpoint: "Clocktower",
    objective: ["Cross the clockwork ledges", "Time the final transfer and ring the bell"],
    delivered: "Midnight mail delivered!",
  },
};
