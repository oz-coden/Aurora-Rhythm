import { gameAwards } from "./achievements.ts";
import type { Award, AwardGroup } from "./award-catalog.ts";
import type { Progress } from "./results.ts";
import { $, button, field, set } from "./ui.ts";

function label(tag: string, text: string) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
const count = (list: Award[]) =>
  list.filter((a) => a.earned).length + " / " + list.length;
const format = (n: number) => n.toLocaleString("ja-JP");

function card(a: Award) {
  const item = document.createElement("li");
  const secret = a.hidden && !a.earned;
  const text = document.createElement("div");
  text.append(
    label("b", secret ? "？？？" : a.name),
    label("small", secret ? "獲得すると条件が表示されます" : a.hint),
  );
  const status = label("span", a.earned ? "✓ 獲得" : "未獲得");
  if (a.earned) item.className = "won";
  else if (!secret && a.goal > 1) {
    status.textContent = format(a.value) + " / " + format(a.goal);
    const bar = document.createElement("progress");
    bar.max = a.goal;
    bar.value = a.value;
    bar.setAttribute("aria-label", a.name);
    text.append(bar);
  }
  item.append(text, status);
  return item;
}

export function awardPanel(summaries: () => Promise<Progress[]>) {
  const dialog = $<HTMLDialogElement>("awardPanel");
  const body = $("awardList");
  const toast = $("awardNotice");
  let timer: number | undefined;
  let revision = 0;
  let groups: AwardGroup[] = [];
  const flatten = () => groups.flatMap(([, items]) => items);
  function render() {
    const list = flatten();
    const earned = list.filter((a) => a.earned).length;
    const bar = $<HTMLProgressElement>("awardMeter");
    bar.max = list.length;
    bar.value = earned;
    set("awardTotal", count(list) + " 獲得");
    // Keep the expanded groups and scroll position on refresh.
    for (const [i, [name, items]] of groups.entries()) {
      let section = body.children[i] as HTMLDetailsElement | undefined;
      if (!section) {
        section = document.createElement("details");
        section.open = i === 0;
        section.append(label("summary", ""), document.createElement("ul"));
        body.append(section);
      }
      section.firstElementChild!.replaceChildren(
        label("strong", name),
        label("span", count(items)),
      );
      section.lastElementChild!.replaceChildren(...items.map(card));
    }
  }
  function update(rows: Progress[], next = gameAwards(rows)) {
    ++revision;
    groups = next;
    const total = count(flatten());
    set("awardCount", total);
    set("progressAwardCount", total);
    button("awards").title = "実績　" + total;
    if (dialog.open) render();
  }
  async function refresh() {
    const seq = ++revision;
    const rows = await summaries();
    const next = gameAwards(rows);
    if (seq === revision) update(rows, next);
    return next.flatMap(([, items]) => items.filter((a) => a.earned));
  }
  function open() {
    dialog.showModal();
    if (groups.length) render();
    body.scrollTop = 0;
    void refresh();
  }
  button("awards").onclick = button("progressAwards").onclick = open;
  button("awardClose").onclick = () => dialog.close();
  void refresh();

  function dismiss() {
    clearTimeout(timer);
    if (
      typeof toast.hidePopover === "function" &&
      toast.matches(":popover-open")
    )
      toast.hidePopover();
    toast.hidden = true;
  }
  function notify(fresh: Award[], result: boolean) {
    if (
      !fresh.length ||
      !field("awardAlerts").checked ||
      document.body.classList.contains("playing")
    )
      return;
    if (result)
      set("resultAwards", "実績解除　" + fresh.map((a) => a.name).join("、"));
    set(
      "awardNotice",
      "実績解除　" +
        fresh[0].name +
        (fresh.length > 1 ? "　ほか" + (fresh.length - 1) + "件" : ""),
    );
    dismiss();
    toast.hidden = false;
    toast.showPopover?.();
    timer = window.setTimeout(dismiss, 4200);
  }
  return {
    update,
    start(manual: boolean) {
      dismiss();
      set("resultAwards", "");
      // Read the baseline before the run. Never poll storage during a song.
      return manual ? refresh() : undefined;
    },
    async finished(before: Promise<Award[]>, current: () => boolean) {
      const [previous, now] = await Promise.all([before, refresh()]);
      if (!current()) return;
      const seen = new Set(previous.map((a) => a.id));
      notify(
        now.filter((a) => !seen.has(a.id)),
        true,
      );
    },
    async special(id: string) {
      const now = await refresh();
      notify(
        now.filter((a) => a.id === id),
        false,
      );
    },
  };
}
