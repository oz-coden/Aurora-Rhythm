import { setFavorite, type DraftInfo } from "./storage.ts";
import { $, button, field, selected, set } from "./ui.ts";

const fold = (s: string) => s.normalize("NFKC").toLowerCase();
const names = new Intl.Collator("ja", { numeric: true, sensitivity: "base" });

export function libraryRows(
  items: DraftInfo[],
  query: string,
  order: string,
  only?: Set<string>,
) {
  const words = fold(query).trim().split(/\s+/);
  const rows = items.filter((d) => {
    if (only && !only.has(d.id)) return false;
    const text = fold(d.title + " " + d.filename);
    return words.every((w) => text.includes(w));
  });
  return rows.sort((a, b) =>
    order === "title"
      ? names.compare(a.title, b.title) || b.updated - a.updated
      : order === "oldest"
        ? a.updated - b.updated
        : b.updated - a.updated,
  );
}

export function libraryList(host: {
  open: (d: DraftInfo) => void;
  remove: (d: DraftInfo) => void;
}) {
  const query = field("libraryQuery"),
    sort = $<HTMLSelectElement>("librarySort"),
    filter = button("libraryStars"),
    box = $("library");
  let items: DraftInfo[] = [],
    favorites = new Set<string>(),
    only = false;
  function render() {
    const rows = libraryRows(
      items,
      query.value,
      sort.value,
      only ? favorites : undefined,
    );
    box.textContent = rows.length
      ? ""
      : items.length
        ? "該当する譜面はありません。"
        : "保存した曲はありません。";
    for (const d of rows) {
      const row = document.createElement("div"),
        open = document.createElement("button"),
        info = document.createElement("small"),
        star = document.createElement("button"),
        remove = document.createElement("button");
      open.textContent = d.title;
      info.textContent =
        d.filename + " · " + new Date(d.updated).toLocaleString("ja-JP");
      open.append(info);
      open.onclick = () => host.open(d);
      star.className = "favorite";
      star.setAttribute("aria-label", d.title + " のお気に入り");
      const paint = () => {
        star.textContent = favorites.has(d.id) ? "★" : "☆";
        selected(star, favorites.has(d.id));
      };
      paint();
      star.onclick = async () => {
        if (star.disabled) return;
        star.disabled = true;
        const add = !favorites.has(d.id);
        try {
          await setFavorite(d.id, add);
          if (add) favorites.add(d.id);
          else favorites.delete(d.id);
          if (!star.isConnected || (only && !add)) render();
          else paint();
          set("libraryStatus", "");
        } catch {
          set("libraryStatus", "お気に入りを保存できませんでした。");
        } finally {
          star.disabled = false;
        }
      };
      remove.textContent = "削除";
      remove.setAttribute("aria-label", d.title + " をライブラリから削除");
      remove.onclick = () => host.remove(d);
      row.append(open, star, remove);
      box.append(row);
    }
  }
  query.oninput = sort.onchange = () => render();
  filter.onclick = () => {
    only = !only;
    selected(filter, only);
    render();
  };
  return {
    show(list: DraftInfo[], stars: Set<string>) {
      items = list;
      favorites = stars;
      $("libraryTools").hidden = !items.length;
      render();
    },
  };
}
