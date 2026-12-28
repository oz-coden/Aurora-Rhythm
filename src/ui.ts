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

// Each sheet keeps its navigation visible while the selected section scrolls.
export function panelSwitch(id: string, onChange?: (panel: string) => void) {
  const buttons = all("#" + id + " button");
  const body = $(id).parentElement!.querySelector<HTMLElement>(".sheetBody")!;
  function select(active: HTMLElement) {
    for (const b of buttons) {
      selected(b, b === active);
      $(b.getAttribute("aria-controls")!).hidden = b !== active;
    }
    body.scrollTop = 0;
    onChange?.(active.getAttribute("aria-controls")!);
  }
  for (const b of buttons) b.onclick = () => select(b);
  return () => select(buttons[0]);
}
