import { useEffect, useState } from "react";
import type { Asset } from "../api/client";
import { SITE_MODEL } from "../data/proposal";
import { useDemoStore } from "../store/demoStore";
import { Icon } from "./icons";
import "./AssistantChat.css";

type Props = {
  userText: string;
  assistantLead: string;
  assistantReply: string | null;
  asset: Asset | null;
  onTyped: () => void;
  onSubmit: (text: string) => void;
};

/* Types a text one character at a time, so the recording shows the
   conversation happening. Resolves `done` when the whole text is shown. */
function useTyped(text: string, speedMs = 18) {
  // The count belongs to a text, so a new text starts from zero without
  // resetting state in the effect.
  const [typed, setTyped] = useState({ text, count: 0 });
  const count = typed.text === text ? typed.count : 0;
  useEffect(() => {
    if (!text) return;
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setTyped({ text, count: i });
      if (i >= text.length) window.clearInterval(id);
    }, speedMs);
    return () => window.clearInterval(id);
  }, [text, speedMs]);
  const shown = text.slice(0, count);
  return { shown, done: text.length > 0 && shown.length === text.length };
}

const megabytes = (bytes: number) =>
  bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(bytes >= 10_000_000 ? 0 : 1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} kB`;

/* Suggested follow-up questions: drawn, without a function */
const SUGGESTIONS = ["Can I add a second robot?", "What if it rains?", "How is my data protected?"];

/* The conversation, as in the design's "Book": the request in an ink bubble
   on the right, the answer in plain words beside the assistant's mark, the
   site model as an attachment once uploaded (POST /assets). The test plan
   itself is in the card beside the conversation. */
export function AssistantChat({ userText, assistantLead, assistantReply, asset, onTyped, onSubmit }: Props) {
  const phase = useDemoStore((s) => s.requestPhase);
  const typedUser = useTyped(phase === "typing" ? userText : "");
  const typedReply = useTyped(assistantReply ?? "");
  const [draft, setDraft] = useState("");

  // When the request has been fully typed into the box, "send" it.
  useEffect(() => {
    if (phase === "typing" && typedUser.done) onTyped();
  }, [phase, typedUser.done, onTyped]);

  const sent = phase !== "idle" && phase !== "typing";
  const editable = phase === "idle";
  const inputValue = editable ? draft : phase === "typing" ? typedUser.shown : "";
  const canSend = editable && draft.trim().length > 0;

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    onSubmit(text);
    setDraft("");
  };

  return (
    <div className="chat">
      <div className="chat__log">
        {sent && <p className="chat__bubble chat__bubble--user">{userText}</p>}
        {assistantReply && (
          <div className="chat__answer">
            <span className="chat__mark"><Icon name="sparkle" /></span>
            <div className="chat__text">
              <p className="chat__lead">{assistantLead}</p>
              <p className="chat__bubble">{typedReply.shown}</p>
              {typedReply.done && (
                <span className={`chat__file${asset ? " chat__file--ok" : ""}`}>
                  <Icon name="paperclip" size={16} />
                  {SITE_MODEL.fileName}
                  {asset && <> · {megabytes(asset.sizeBytes)}</>}
                  {asset && <Icon name="check" size={16} />}
                </span>
              )}
            </div>
          </div>
        )}
        {typedReply.done && (
          <div className="chat__suggestions" aria-hidden="true">
            {SUGGESTIONS.map((s) => (
              <span key={s} className="chat__suggestion">
                {s}
              </span>
            ))}
          </div>
        )}
      </div>

      <form className="chat__input" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input
          type="text"
          aria-label="Describe what you want to test"
          placeholder="Ask anything, or describe a change…"
          value={inputValue}
          readOnly={!editable}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Icon name="paperclip" className="chat__clip" />
        <button type="submit" className="btn btn--ink" disabled={!canSend}>
          <Icon name="send" /> Send
        </button>
      </form>
    </div>
  );
}
