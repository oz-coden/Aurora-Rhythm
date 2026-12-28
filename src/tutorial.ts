import { assigned, keyLabel, type Controls } from "./controls.ts";
import { grade, label } from "./rules.ts";
import { type feedback, timingText } from "./feedback.ts";
import { $, button, set } from "./ui.ts";

// The lesson uses its own visual clock with no song, replay or score writes.
export function tutorial(
  options: Controls,
  sounds: ReturnType<typeof feedback>,
) {
  const dialog = $<HTMLDialogElement>("lesson"),
    pad = button("trainerKey"),
    note = $("trainingNote");
  const lead = 1600,
    hold = 800;
  let frame = 0,
    step = 0,
    target = 0,
    done = false,
    active = "",
    lane = 0,
    head = 0;
  function describe() {
    lane = [3, 4, options.six ? 6 : 0][step];
    const key = keyLabel(options.codes[lane]);
    set("lessonIndex", "HOW TO PLAY　/　0" + (step + 1) + "　OF　03");
    set(
      "lessonTitle",
      [
        "白い線でタップ",
        "金色は長押し",
        options.six ? "6鍵で演奏" : "両端の光はひとつ",
      ][step],
    );
    set(
      "lessonGuide",
      [
        "光が白い線に重なったら、" + key + " キーか下のボタンを1回押そう。",
        key + " で金色の先端を取り、帯の最後まで押し続けよう。",
        options.six
          ? "6鍵モードでは両端の光は自動。右端の " + key + " を叩こう。"
          : "本番では左右の光を " +
            key +
            " の1回で取れるよ。タッチなら左右どちらか一方でOK。",
      ][step],
    );
    set("trainerKey", key);
    set("lessonNext", step === 2 ? "演奏画面へ" : "次へ");
    note.className = step === 1 ? "long" : lane === 0 ? "pair" : "";
  }
  function retry() {
    done = false;
    active = "";
    target = performance.now() + lead;
    note.hidden = false;
    note.style.bottom = "96%";
    pad.classList.remove("pressed");
    set("lessonTarget", "");
    set("lessonReply", "何度でも試せます。記録には残りません。");
  }
  function complete(g: number, text: string) {
    active = "";
    pad.classList.remove("pressed");
    sounds.grade(g);
    done = g < 3;
    set("lessonReply", text + (done ? "　成功！" : "　もう一度。"));
    set("lessonTarget", done ? label[g] : "");
    note.hidden = done;
    if (!done) target = performance.now() + lead;
  }
  function press(id: string, at: number) {
    if (active || done || !dialog.open) return;
    sounds.tap();
    const dt = at - target,
      g = grade(dt);
    if (g === 3 || step !== 1) {
      complete(g, timingText(dt));
      return;
    }
    head = g;
    active = id;
    pad.classList.add("pressed");
    set("lessonReply", "そのまま押し続けよう！");
  }
  function release(id: string, at: number) {
    if (active !== id) return;
    if (at >= target + hold - 120) complete(head, "長押しできたね！");
    else complete(3, "帯の最後まで押してみよう。");
  }
  function tick(now: number) {
    if (!dialog.open) return;
    if (!done) {
      if (active && now >= target + hold) complete(head, "長押しできたね！");
      else if (!active && now > target + 350) {
        target = now + lead;
        set("lessonReply", "白い線に重なる瞬間を狙おう。");
      }
      note.style.bottom = 16 + (80 * (target - now)) / lead + "%";
    }
    frame = requestAnimationFrame(tick);
  }
  button("learn").onclick = () => {
    step = 0;
    describe();
    retry();
    dialog.showModal();
    pad.focus({ preventScroll: true });
    dialog.scrollTop = 0;
    void sounds.unlock().catch(() => {});
    frame = requestAnimationFrame(tick);
  };
  button("leaveLesson").onclick = () => dialog.close();
  button("lessonNext").onclick = () => {
    if (step === 2) {
      dialog.close();
      return;
    }
    step++;
    describe();
    retry();
    pad.focus({ preventScroll: true });
  };
  button("lessonReset").onclick = retry;
  dialog.onclose = () => {
    cancelAnimationFrame(frame);
    active = "";
  };
  window.addEventListener("blur", () => {
    if (dialog.open && !done) retry();
  });
  dialog.onkeydown = (e) => {
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      !assigned(options, lane).some((k) => k === e.code)
    )
      return;
    e.preventDefault();
    if (!e.repeat) press(e.code, e.timeStamp);
  };
  dialog.onkeyup = (e) => release(e.code, e.timeStamp);
  pad.onpointerdown = (e) => {
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    press(String(e.pointerId), e.timeStamp);
  };
  pad.onpointerup =
    pad.onpointercancel =
    pad.onlostpointercapture =
      (e) => release(String(e.pointerId), e.timeStamp);
}
