import { create } from "zustand";
import type { Testbed } from "../api/client";
import { accepted, checkItem, formatOfFile, newItem, placeItems, withDelivery, type Item, type ItemKind } from "../plan/bring";
import { draftFrom, draftFromDocument, respond, sectionsOf, setupFor, type Chip, type Context, type Reply, type Turn } from "../plan/assistant";
import { SECTIONS, emptyPlan, newId, uncovered, type Plan, type SectionId } from "../plan/model";
import { defaultAnswer, itemOfQuestion, itemQuestion, otherAnswer, questionFor, questionsFor, type QuestionId } from "../plan/questions";
import { templateFrom, type Template } from "../plan/templates";

/* The test plan of "Tell us about your test" and the conversation it lives
   in (front end only). The user picks a way to start; a template, the
   assistant, a document or the user fills the plan in. The plan is a card
   in the conversation (a "plan" message, once). What the assistant writes
   is marked for review per section, with what was there before, so it can
   be accepted, edited (an edit accepts it) or undone. */

export type Source = "template" | "assistant" | "document" | "blank";

export type ChatMessage = {
  id: string;
  /** "plan": where the plan card sits in the conversation (the summary);
      "question": one of the questions about the plan */
  from: "user" | "assistant" | "note" | "plan" | "question" | "item";
  question?: QuestionId;
  /** "item": what to do next with one thing the user brings (upload it,
      its connection details, where to send it) */
  item?: string;
  lead?: string;
  text: string;
  chips?: Chip[];
  file?: string;
  /** The section a note is about, so edits in a row update one note */
  section?: SectionId;
};

type PlanState = {
  plan: Plan | null;
  source: Source | null;
  sourceName: string | null;
  /** Sections the assistant changed and the user has not reviewed: what was there before */
  reviews: Partial<Record<SectionId, Partial<Plan>>>;
  /** The assistant at work: what it says it is doing */
  busy: string | null;
  /** While a first draft is written: the sections not written yet */
  pending: SectionId[];
  chat: ChatMessage[];
  /** Text the director types into the composer, then sends */
  autoType: string | null;
  /** Text put in the message box for the user to edit, then send */
  prefill: string | null;
  /** The user has picked how to start (first step of the screen) */
  entered: boolean;
  picking: boolean;
  /** The example open to read, in the examples */
  reading: string | null;
  /** The example the plan was taken from as it is, straight to booking:
      going back from the booking reopens it */
  example: string | null;
  saved: Template[];
  /** A section to scroll to and flash once */
  flash: { section: SectionId; at: number } | null;
  toast: string | null;
  /** The question open now, the ones still to come, how far along */
  asking: QuestionId | null;
  queue: QuestionId[];
  asked: number;
  total: number;

  setPicking: (open: boolean) => void;
  setReading: (id: string | null) => void;
  setExample: (id: string | null) => void;
  /** Back to the examples, with one open to read (or none) */
  openExample: (id: string | null) => void;
  /** Into the workspace with the assistant, before anything is written */
  enter: () => void;
  /** Back to the first step; the plan and the conversation are kept */
  leave: () => void;
  /** A new start: no plan, no conversation */
  restart: () => void;
  /** An example as the plan; `ask`: then the questions, else the summary at once */
  startTemplate: (template: Template, ctx: Context, ask?: boolean) => void;
  /** The answer to the open question: its change to the plan, in the user's words.
      `again`: the same question comes back (with this lead) to check the answer */
  answer: (patch: Partial<Plan>, text: string, again?: string) => void;
  /** The suggested answers for the questions left, then the summary */
  skipQuestions: (ctx: Context) => void;
  /** One question again, from the summary */
  reask: (id: QuestionId) => void;
  startBlank: () => void;
  ask: (text: string, ctx: Context) => void;
  readDocument: (fileName: string, ctx: Context) => void;
  /** A change made by the assistant (a suggestion picked, a lab added) */
  assist: (patch: Partial<Plan>, turns: Turn[]) => void;
  /** A change made by the user in the form */
  edit: (patch: Partial<Plan>, section: SectionId) => void;
  rename: (name: string) => void;
  syncLabs: (labs: Testbed[]) => void;
  /* "What I'm bringing": the items, and what happens to them (simulated) */
  addItem: (kind: ItemKind) => string;
  editItem: (id: string, patch: Partial<Item>) => void;
  removeItem: (id: string) => void;
  /** An item the assistant drafted, checked by the user */
  reviewItem: (id: string) => void;
  uploadItem: (id: string, file: { name: string; size: number }) => void;
  cancelUpload: (id: string) => void;
  /** The lab installs what was uploaded (once booked) */
  installItem: (id: string) => void;
  /** `ok`: the test passes even the first time (the director) */
  testLink: (id: string, ok?: boolean) => void;
  shipItem: (id: string) => void;
  checkInItem: (id: string) => void;
  accept: (section: SectionId) => void;
  undo: (section: SectionId) => void;
  acceptAll: () => void;
  saveTemplate: () => void;
  setAutoType: (text: string | null) => void;
  setPrefill: (text: string | null) => void;
  clearToast: () => void;
  reset: () => void;
};

const initial = {
  plan: null as Plan | null,
  source: null as Source | null,
  sourceName: null as string | null,
  reviews: {} as Partial<Record<SectionId, Partial<Plan>>>,
  busy: null as string | null,
  pending: [] as SectionId[],
  chat: [] as ChatMessage[],
  autoType: null as string | null,
  prefill: null as string | null,
  entered: false,
  picking: false,
  reading: null as string | null,
  example: null as string | null,
  saved: [] as Template[],
  flash: null as { section: SectionId; at: number } | null,
  toast: null as string | null,
  asking: null as QuestionId | null,
  queue: [] as QuestionId[],
  asked: 0,
  total: 0,
};

let seq = 0;
const msgId = () => `m${++seq}`;

/* A reset (or a new start) stops the assistant's timers: their changes
   belong to an older plan */
let generation = 0;
const later = (ms: number, run: () => void) => {
  const gen = generation;
  window.setTimeout(() => {
    if (gen === generation) run();
  }, ms);
};

/* The simulated work on an item (an upload, a test, a parcel): one timer
   per item, so an upload can be cancelled */
const work = new Map<string, number>();
const stopWork = (id: string) => {
  const t = work.get(id);
  if (t !== undefined) {
    window.clearTimeout(t);
    window.clearInterval(t);
    work.delete(id);
  }
};
const stopAllWork = () => [...work.keys()].forEach(stopWork);

const keysOf = (section: SectionId): (keyof Plan)[] => (section === "labs" ? ["labs", "needs"] : [section]);

const pick = (plan: Plan, keys: (keyof Plan)[]): Partial<Plan> =>
  Object.fromEntries(keys.map((k) => [k, plan[k]])) as Partial<Plan>;

const titleOf = (id: SectionId) => SECTIONS.find((s) => s.id === id)?.title ?? id;

/* The plan card (the summary) sits at the end of the conversation, once */
const withCard = (chat: ChatMessage[]): ChatMessage[] => [...chat.filter((m) => m.from !== "plan"), { id: msgId(), from: "plan", text: "" }];

export const usePlanStore = create<PlanState>((set, get) => {
  /* The labs in the request, as last synced: a draft written over a few
     moments sets up the labs added meanwhile */
  let requestLabs: Testbed[] | null = null;

  /* Applies an assistant patch: each section it touches keeps what was
     there before (unless already waiting for review) */
  const applyPatch = (patch: Partial<Plan>) => {
    const { plan, reviews } = get();
    const base = plan ?? emptyPlan();
    const next = { ...base, ...patch };
    const marked = { ...reviews };
    for (const s of sectionsOf(patch)) {
      if (!marked[s]) marked[s] = pick(base, keysOf(s));
    }
    const first = sectionsOf(patch)[0];
    set({ plan: next, reviews: marked, flash: first ? { section: first, at: Date.now() } : get().flash });
  };

  const say = (turns: Turn[]) =>
    set((s) => ({ chat: [...s.chat, ...turns.map((t) => ({ id: msgId(), from: "assistant" as const, ...t }))] }));

  /* The question after the one answered, or the summary once none is left.
     The labs are asked about only while they still fall short. */
  const askNext = () => {
    const { plan, asked } = get();
    if (!plan) return;
    let [id, ...rest] = get().queue;
    const gone = (q: QuestionId | undefined) => {
      const item = q ? itemOfQuestion(q) : null;
      return item !== null && !plan.bring.some((i) => i.id === item);
    };
    while ((id === "labs" && uncovered(plan).length === 0) || gone(id)) [id, ...rest] = rest;
    if (!id) {
      finish();
      return;
    }
    const text = questionFor(id, plan, { labs: requestLabs ?? [], catalogue: requestLabs ?? [] }).text;
    set((s) => ({
      asking: id,
      queue: rest,
      asked: asked + 1,
      busy: null,
      chat: [...s.chat, { id: msgId(), from: "question", question: id, text }],
    }));
  };

  /* The same question again, to check an answer (no step forward) */
  const askAgain = (id: QuestionId, text: string) =>
    set((s) => ({ asking: id, busy: null, chat: [...s.chat, { id: msgId(), from: "question", question: id, text }] }));

  /* The items, with what changed in one of them */
  const setItem = (id: string, change: (i: Item) => Item) => {
    const { plan } = get();
    if (!plan) return;
    set({ plan: { ...plan, bring: plan.bring.map((i) => (i.id === id ? change(i) : i)) } });
  };
  const itemOf = (id: string) => get().plan?.bring.find((i) => i.id === id);

  /* The summary: the plan, to check before booking */
  const finish = () => {
    const { plan } = get();
    if (plan && plan.needs.length === 0 && requestLabs?.length) {
      // Nothing said about what the test needs: everything the labs offer
      const needs = [...new Set(requestLabs.flatMap((t) => t.domains))];
      set({ plan: { ...plan, needs, labs: setupFor(requestLabs, needs) } });
    }
    set({ asking: null, queue: [], busy: null });
    say([{ lead: "Here's your plan.", text: "Check it below. Click a part to change your answer, or ask me for anything else." }]);
    set((s) => ({ chat: withCard(s.chat) }));
  };

  const startQuestions = () => {
    const { plan } = get();
    if (!plan) return;
    const queue = questionsFor(plan);
    set({ reviews: {}, pending: [], queue, asked: 0, total: queue.length });
    askNext();
  };

  /* A first draft: the plan, then the questions to make it right */
  const writeDraft = (reply: Reply, source: Source, sourceName: string | null) => {
    const plan: Plan = { ...emptyPlan(), ...reply.patch };
    // Labs added to the request while the draft was being written are set up too
    if (requestLabs) plan.labs = setupFor(requestLabs, plan.needs, plan.labs);
    // What the user brings, as the assistant heard it: to review, at the suggested labs
    plan.bring = placeItems(plan.bring.map((i) => ({ ...i, drafted: true })), requestLabs ?? []);
    set({ plan, source, sourceName, reviews: {}, pending: [], picking: false, busy: null });
    say([
      {
        lead: reply.turns[0]?.lead ?? "Here's a first draft of your plan.",
        text: "A few quick questions to get it right. Pick an answer, or type your own.",
      },
    ]);
    startQuestions();
  };

  return {
    ...initial,

    setPicking: (picking) => set({ picking, reading: null }),
    setReading: (reading) => set({ reading }),
    setExample: (example) => set({ example }),
    openExample: (id) => set({ entered: false, picking: true, reading: id }),
    enter: () => set({ entered: true, picking: false }),
    leave: () => set({ entered: false, picking: false }),
    restart: () => {
      generation++;
      stopAllWork();
      set({ plan: null, source: null, sourceName: null, reviews: {}, busy: null, pending: [], chat: [], autoType: null, flash: null, example: null, reading: null, asking: null, queue: [] });
    },

    startTemplate: (template, ctx, ask = true) => {
      generation++;
      const built = template.build();
      const plan: Plan = { ...built, labs: setupFor(ctx.labs, built.needs), bring: placeItems(built.bring, ctx.labs) };
      set({ plan, source: "template", sourceName: template.name, reviews: {}, entered: true, picking: false, reading: null, example: null, busy: null, pending: [], chat: [], asking: null, queue: [] });
      if (!ask) {
        say([{ lead: `Here's the "${template.name}" example, as it is.` , text: "Click a part to change it, or ask me for anything else." }]);
        set((s) => ({ chat: withCard(s.chat) }));
        return;
      }
      say([{ lead: `Here's the "${template.name}" example.`, text: "A few quick questions to make it yours. Pick an answer, or type your own." }]);
      startQuestions();
    },

    answer: (patch, text, again) => {
      const { plan, asking } = get();
      if (!plan || !asking) return;
      const next: Plan = { ...plan, ...patch };
      // What the test needs changed: the labs are set up for it again
      if (patch.needs && requestLabs) next.labs = setupFor(requestLabs, next.needs);
      if (patch.bring) next.bring = placeItems(next.bring, requestLabs ?? []);
      set((s) => ({ plan: next, asking: null, busy: again ? "Checking with the labs…" : "", chat: [...s.chat, { id: msgId(), from: "user", text }] }));
      if (again) {
        later(900, () => askAgain(asking, again));
        return;
      }
      // What the user brings: then one question per thing
      if (asking === "bring" && next.bring.length) {
        set((s) => ({
          queue: [...next.bring.map((i) => itemQuestion(i.id)), ...s.queue.filter((q) => !itemOfQuestion(q))],
          total: s.total + next.bring.length,
        }));
      }
      const itemId = itemOfQuestion(asking);
      if (!itemId) {
        later(450, askNext);
        return;
      }
      // One thing: checked against its lab (the labs synced by now). Sent to
      // a lab that can't take it: the same question, with why. Otherwise what
      // to do next with it, then the next question.
      later(700, () => {
        const item = get().plan?.bring.find((i) => i.id === itemId);
        const check = item ? checkItem(item, requestLabs ?? []) : null;
        if (check && "problem" in check && check.problem === "lab") {
          askAgain(asking, check.text);
          return;
        }
        if (item) set((s) => ({ chat: [...s.chat, { id: msgId(), from: "item", item: item.id, text: "" }] }));
        askNext();
      });
    },

    skipQuestions: (ctx) => {
      const { plan, asking, queue } = get();
      if (!plan || !asking) return;
      let next = plan;
      for (const id of [asking, ...queue]) {
        if (id === "labs") continue;
        next = { ...next, ...defaultAnswer(questionFor(id, next, ctx), next).patch };
      }
      set((s) => ({ plan: next, asking: null, queue: [], chat: [...s.chat, { id: msgId(), from: "user", text: "Use your suggestions for the rest." }] }));
      later(400, finish);
    },

    reask: (id) => {
      const { plan, asking } = get();
      if (!plan || asking) return;
      set({ queue: [id], asked: 0, total: 1 });
      askNext();
    },

    startBlank: () => {
      generation++;
      set({ plan: emptyPlan(), source: "blank", sourceName: null, reviews: {}, entered: true, picking: false, reading: null, example: null, busy: null, pending: [], chat: [], asking: null, queue: [] });
      say([{ lead: "Let's build your plan together.", text: "I'll ask a few questions, one at a time. Pick an answer, or type your own." }]);
      startQuestions();
    },

    ask: (text, ctx) => {
      const { plan, asking } = get();
      // A question is open: what is typed is the answer to it. What the user
      // brings comes back drafted, to check where each thing goes.
      if (plan && asking === "bring") {
        const patch = otherAnswer(asking, text, plan, ctx);
        const added = (patch.bring?.length ?? 0) - plan.bring.length;
        if (patch.bring && patch.bring.length === 0) {
          get().answer(patch, text);
          return;
        }
        get().answer(
          patch,
          text,
          added > 0
            ? `I added ${added === 1 ? "1 thing" : `${added} things`} from what you said. Check how each one gets there, then continue.`
            : "I couldn't tell what that is. Add it with the buttons below, or say it another way.",
        );
        return;
      }
      if (plan && asking) {
        get().answer(otherAnswer(asking, text, plan, ctx), text);
        return;
      }
      set((s) => ({ chat: [...s.chat, { id: msgId(), from: "user", text }], entered: true }));
      const empty = !plan || (plan.goal === "" && plan.steps.length === 0);
      if (empty) {
        generation++;
        set({ busy: "Drafting your plan…" });
        const reply = draftFrom(text, ctx, plan);
        later(900, () => writeDraft(reply, "assistant", null));
        return;
      }
      set({ busy: "Thinking…" });
      later(700, () => {
        const current = get().plan;
        if (!current) return;
        const reply = respond(current, text, ctx);
        if (Object.keys(reply.patch).length) applyPatch(reply.patch);
        set({ busy: null });
        say(reply.turns);
      });
    },

    readDocument: (fileName, ctx) => {
      generation++;
      set((s) => ({
        chat: [...s.chat, { id: msgId(), from: "user", text: "Here is my proposal.", file: fileName }],
        busy: `Reading ${fileName}…`,
        entered: true,
        picking: false,
      }));
      const reply = draftFromDocument(fileName, ctx, get().plan);
      later(1400, () => writeDraft(reply, "document", fileName));
    },

    assist: (patch, turns) => {
      if (Object.keys(patch).length) applyPatch(patch);
      say(turns);
    },

    edit: (patch, section) => {
      const { plan, reviews, chat } = get();
      if (!plan) return;
      const rest = { ...reviews };
      delete rest[section];
      // One note per run of edits to the same section
      const last = chat[chat.length - 1];
      const text = `You edited ${titleOf(section).toLowerCase()}.`;
      const notes =
        last?.from === "note" && last.section === section ? chat : [...chat, { id: msgId(), from: "note" as const, text, section }];
      set({ plan: { ...plan, ...patch }, reviews: rest, chat: notes });
    },

    rename: (name) => {
      const { plan } = get();
      if (plan) set({ plan: { ...plan, name } });
    },

    syncLabs: (labs) => {
      requestLabs = labs;
      const { plan } = get();
      if (!plan) return;
      const same = plan.labs.length === labs.length && labs.every((t, i) => plan.labs[i]?.labId === t.id);
      if (!same) set({ plan: { ...plan, labs: setupFor(labs, plan.needs, plan.labs), bring: placeItems(plan.bring, labs) } });
    },

    addItem: (kind) => {
      const { plan } = get();
      if (!plan) return "";
      const item = newItem(newId("item"), kind, requestLabs ?? []);
      set({ plan: { ...plan, bring: [...plan.bring, item] } });
      return item.id;
    },

    // Any change by the user counts as a review
    editItem: (id, patch) =>
      setItem(id, (i) => {
        const next: Item = { ...i, drafted: false, ...patch };
        return patch.delivery ? withDelivery(next, patch.delivery) : next;
      }),

    removeItem: (id) => {
      stopWork(id);
      const { plan } = get();
      if (plan) set({ plan: { ...plan, bring: plan.bring.filter((i) => i.id !== id) } });
    },

    reviewItem: (id) => setItem(id, (i) => ({ ...i, drafted: false })),

    // About 2 to 4 seconds, by size, in small uneven steps
    // A file in a format the labs don't take is not sent: the check says
    // what to convert it to
    uploadItem: (id, file) => {
      stopWork(id);
      const item = itemOf(id);
      if (!item) return;
      const format = formatOfFile(file.name, item.kind) ?? item.format;
      if (format && !accepted(format)) {
        setItem(id, (i) => ({ ...i, drafted: false, format, file: undefined }));
        return;
      }
      if (format !== item.format) setItem(id, (i) => ({ ...i, format }));
      const total = Math.min(4000, 1800 + file.size / 200_000);
      setItem(id, (i) => ({ ...i, drafted: false, file: { name: file.name, size: file.size, progress: 0, state: "uploading" } }));
      const tick = window.setInterval(() => {
        const f = itemOf(id)?.file;
        if (!f || f.state !== "uploading") return stopWork(id);
        const progress = Math.min(1, f.progress + (120 / total) * (0.6 + Math.random() * 0.8));
        setItem(id, (i) => ({ ...i, file: { ...f, progress, state: progress >= 1 ? "uploaded" : "uploading" } }));
        if (progress >= 1) stopWork(id);
      }, 120);
      work.set(id, tick);
    },

    cancelUpload: (id) => {
      stopWork(id);
      setItem(id, (i) => ({ ...i, file: undefined }));
    },

    installItem: (id) => {
      const f = itemOf(id)?.file;
      if (!f || f.state !== "uploaded") return;
      setItem(id, (i) => ({ ...i, file: { ...f, state: "installing" } }));
      work.set(
        id,
        window.setTimeout(() => {
          work.delete(id);
          const now = itemOf(id)?.file;
          if (now?.state === "installing") setItem(id, (i) => ({ ...i, file: { ...now, state: "installed" } }));
        }, 1600),
      );
    },

    // The first test fails as it would for real: nothing runs on the user's
    // side yet. The next one reaches the lab.
    testLink: (id, ok = false) => {
      const item = itemOf(id);
      if (!item?.link || item.link.state === "testing") return;
      stopWork(id);
      const tries = item.link.tries;
      setItem(id, (i) => ({ ...i, link: { ...i.link!, state: "testing" } }));
      work.set(
        id,
        window.setTimeout(() => {
          work.delete(id);
          const pass = ok || tries > 0;
          setItem(id, (i) => ({
            ...i,
            link: { ...i.link!, state: pass ? "ok" : "failed", tries: tries + 1, ms: pass ? 30 + Math.round(Math.random() * 18) : undefined },
          }));
        }, 1500),
      );
    },

    // The parcel travels in a few seconds; the lab checks it in
    shipItem: (id) => {
      stopWork(id);
      setItem(id, (i) => ({ ...i, parcel: { state: "shipped" } }));
      work.set(
        id,
        window.setTimeout(() => {
          work.delete(id);
          setItem(id, (i) => ({ ...i, parcel: { state: "arrived" } }));
        }, 3200),
      );
    },

    checkInItem: (id) => {
      stopWork(id);
      setItem(id, (i) => ({ ...i, parcel: { state: "shipped" } }));
      work.set(
        id,
        window.setTimeout(() => {
          work.delete(id);
          setItem(id, (i) => ({ ...i, parcel: { state: "arrived" } }));
        }, 1000),
      );
    },

    accept: (section) =>
      set((s) => {
        const rest = { ...s.reviews };
        delete rest[section];
        return { reviews: rest };
      }),

    undo: (section) => {
      const { plan, reviews } = get();
      const before = reviews[section];
      if (!plan || !before) return;
      const rest = { ...reviews };
      delete rest[section];
      set({ plan: { ...plan, ...before }, reviews: rest });
    },

    acceptAll: () => set({ reviews: {} }),

    saveTemplate: () => {
      const { plan, saved } = get();
      if (!plan) return;
      const template = templateFrom(plan);
      set({ saved: [template, ...saved], toast: `Saved "${template.name}" to your templates` });
    },

    setAutoType: (autoType) => set({ autoType }),
    setPrefill: (prefill) => set({ prefill }),
    clearToast: () => set({ toast: null }),

    reset: () => {
      generation++;
      stopAllWork();
      set({ ...initial, saved: get().saved });
    },
  };
});
