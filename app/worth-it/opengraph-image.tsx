import { card } from "@/lib/share";
import { areas } from "@/lib/worth";
export const alt = "Is government spending worth the money?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
const share = Math.round(areas.find((a) => a.key === "National Defense")!.share);
export default () => card({ eyebrow: "Worth it?", title: "Is government spending worth the money?", line: `What came back for each $1, and where we found no study at all, like the ${share}¢ of each federal dollar that goes to defense.` });
