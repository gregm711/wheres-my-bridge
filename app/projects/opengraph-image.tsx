import { photoFor } from "@/lib/art";
import { projects } from "@/lib/data";
import { card } from "@/lib/share";
export const alt = "Big public projects, dollar by dollar";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default () => card({ eyebrow: "Projects", title: "Every project, dollar by dollar", line: `${projects.length.toLocaleString("en-US")} big public projects: the first price, the price now, and when they'll be done.`, photo: photoFor("fhwa-3269")?.file });
