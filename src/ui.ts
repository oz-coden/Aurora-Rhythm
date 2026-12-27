export const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export const all = (q: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(q));
export const set = (id: string, text: string) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};
export const button = (id: string) => $<HTMLButtonElement>(id);
export const field = (id: string) => $<HTMLInputElement>(id);
export const selected = (b: HTMLElement, chosen: boolean) =>
  b.setAttribute("aria-pressed", String(chosen));
export const clock = (ms: number) =>
  [Math.floor(Math.max(0, ms) / 60000), Math.floor(Math.max(0, ms) / 1000) % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
