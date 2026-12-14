import { useRef, useState } from "react";
import type { Testbed } from "../../api/client";
import { countryName } from "../../data/look";
import { ACCEPTS, acceptOf, addressOf, arriveBy, checkItem, remindOn, shortDay, shortName, type Item } from "../../plan/bring";
import { FIRST_DAY } from "../../plan/questions";
import { usePlanStore } from "../../store/planStore";
import { Icon } from "../icons";
import "./BringPanel.css";

/* What to do next with one thing the user brings, in the conversation
   after its question: upload it (now or later), its connection details and
   a connection test, or where and by when to send it. Stays live in the
   conversation. Uploads, tests and parcels are simulated (planStore). */

const mb = (bytes: number) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(0.1, bytes / 1e6).toFixed(1)} MB`);

/* Connection details for a remote item: made up per item, stable */
function linkDetails(item: Item, lab: Testbed | undefined) {
  const code = item.id.replace(/[^a-z0-9]/gi, "").slice(-6).toUpperCase().padStart(6, "7");
  const host = `${(lab ? shortName(lab) : "lab").toLowerCase()}.labs.viteia.eu`;
  return item.link?.mode === "stream"
    ? { endpoint: `wss://${host}/stream/${code.toLowerCase()}`, key: `vk_live_${code}9F2Q` }
    : { endpoint: `https://${host}/v1/connect/${code.toLowerCase()}`, key: `vk_live_${code}9F2Q` };
}

function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="bitem__copy"
      aria-label={`Copy ${label}`}
      onClick={() => {
        navigator.clipboard?.writeText(text).catch(() => undefined);
        setDone(true);
        window.setTimeout(() => setDone(false), 1400);
      }}
    >
      <Icon name={done ? "check" : "copy"} size={14} />
      {done ? "Copied" : "Copy"}
    </button>
  );
}

/* Upload: the accepted formats, then the file (none, on its way, in) */
function UploadPanel({ item }: { item: Item }) {
  const upload = usePlanStore((s) => s.uploadItem);
  const cancel = usePlanStore((s) => s.cancelUpload);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const f = item.file;
  const kind = item.kind === "device" ? null : item.kind;
  const pick = (file: File | undefined) => file && upload(item.id, { name: file.name, size: file.size });
  return (
    <div className="bitem__panel">
      <input
        ref={input}
        type="file"
        hidden
        accept={acceptOf(item)}
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {!f ? (
        <div
          className={`bitem__drop${over ? " bitem__drop--over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            pick(e.dataTransfer.files[0]);
          }}
        >
          <span className="bitem__drop-icon" aria-hidden="true">
            <Icon name="upload" size={18} />
          </span>
          <span className="bitem__drop-text">
            <strong>Drop the file here, or upload it later</strong>
            <span>{kind ? `Accepted: ${ACCEPTS[kind]}.` : ""} It doesn't have to be the final version.</span>
          </span>
          <button type="button" className="btn btn--ghost bitem__btn" onClick={() => input.current?.click()}>
            Choose file
          </button>
        </div>
      ) : (
        <div className={`bitem__file bitem__file--${f.state}`}>
          <Icon name="file" size={18} />
          <span className="bitem__file-text">
            <strong>{f.name}</strong>
            <span>
              {f.state === "uploading"
                ? `${mb(f.size * f.progress)} of ${mb(f.size)} · ${Math.round(f.progress * 100)} %`
                : f.state === "installed"
                  ? `${mb(f.size)} · installed`
                  : f.state === "installing"
                    ? `${mb(f.size)} · installing…`
                    : `${mb(f.size)} · uploaded`}
            </span>
            {f.state === "uploading" && (
              <span className="bitem__bar" role="progressbar" aria-valuenow={Math.round(f.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${f.name}`}>
                <i style={{ width: `${f.progress * 100}%` }} />
              </span>
            )}
          </span>
          {f.state === "uploading" ? (
            <button type="button" className="bitem__link" onClick={() => cancel(item.id)}>
              Cancel
            </button>
          ) : (
            <span className="bitem__file-actions">
              <Icon name="check" size={16} />
              <button type="button" className="bitem__link" onClick={() => input.current?.click()}>
                Replace
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* Remote: the software stays at the company and connects out to the lab */
function RemotePanel({ item, lab }: { item: Item; lab: Testbed | undefined }) {
  const edit = usePlanStore((s) => s.editItem);
  const test = usePlanStore((s) => s.testLink);
  const link = item.link!;
  const d = linkDetails(item, lab);
  const at = lab ? shortName(lab) : "the lab";
  return (
    <div className="bitem__panel">
      <div className="bitem__seg bitem__seg--small" role="radiogroup" aria-label="Connection">
        {(
          [
            ["api", "API"],
            ["stream", "Live data stream"],
          ] as const
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={link.mode === mode}
            className={link.mode === mode ? "is-on" : ""}
            onClick={() => edit(item.id, { link: { mode, state: "idle", tries: 0 } })}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="bitem__note">
        It stays at your company and connects out to {at} with these details. Nothing is copied to the lab.
      </p>
      <dl className="bitem__creds">
        <div>
          <dt>{link.mode === "stream" ? "Stream" : "Endpoint"}</dt>
          <dd>
            <code>{d.endpoint}</code>
            <Copy text={d.endpoint} label="the endpoint" />
          </dd>
        </div>
        <div>
          <dt>Access key</dt>
          <dd>
            <code>{`${d.key.slice(0, 10)}••••••${d.key.slice(-4)}`}</code>
            <Copy text={d.key} label="the access key" />
          </dd>
        </div>
      </dl>
      <div className={`bitem__test bitem__test--${link.state}`} aria-live="polite">
        {link.state === "ok" ? (
          <>
            <Icon name="check" size={16} />
            <span>
              <strong>Connected</strong> · {link.ms} ms round trip to {at}
            </span>
            <button type="button" className="bitem__link" onClick={() => test(item.id)}>
              Test again
            </button>
          </>
        ) : link.state === "failed" ? (
          <>
            <Icon name="warning" size={16} />
            <span>
              <strong>No connection yet.</strong> {at} heard nothing from your side. Start your software with these details,
              then test again.
            </span>
            <button type="button" className="btn btn--ghost bitem__btn" onClick={() => test(item.id)}>
              <Icon name="restart" size={14} /> Test again
            </button>
          </>
        ) : (
          <>
            <span>{link.state === "testing" ? `Reaching ${at}…` : "Not tested yet. You can test now or before test day."}</span>
            <button type="button" className="btn btn--ghost bitem__btn" disabled={link.state === "testing"} onClick={() => test(item.id)}>
              {link.state === "testing" ? <span className="bitem__spin" aria-hidden="true" /> : <Icon name="pulse" size={14} />}
              {link.state === "testing" ? "Testing…" : "Test connection"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* Ship or bring: where, and by when */
function ParcelPanel({ item, lab, testDay }: { item: Item; lab: Testbed | undefined; testDay: string }) {
  if (!lab) return null;
  const address = addressOf(lab, countryName);
  const ship = item.delivery === "ship";
  return (
    <div className="bitem__panel">
      <div className="bitem__ship">
        <span className="bitem__address">
          <Icon name="pin" size={16} />
          <span>
            {address.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </span>
          <Copy text={address.join("\n")} label="the address" />
        </span>
        <span className="bitem__deadline">
          <Icon name="calendar" size={16} />
          <span>
            <strong>{ship ? `Arrive by ${shortDay(arriveBy(testDay))}` : `Bring it on ${shortDay(testDay)}`}</strong>
            <span>{ship ? `3 days before your test on ${shortDay(testDay)}` : "Check in at reception by 08:30"}</span>
          </span>
        </span>
      </div>
      {ship && (
        <p className="bitem__note bitem__note--icon">
          <Icon name="bell" size={14} /> We'll remind you on {shortDay(remindOn(testDay))} if it hasn't arrived. Write your booking
          number on the box.
        </p>
      )}
    </div>
  );
}

const LEAD: Record<Item["delivery"], string> = {
  upload: "Upload it now, or any time before test day.",
  remote: "Here's how it connects.",
  ship: "Here's where to send it.",
  carry: "Here's where to bring it.",
};

export function ItemPanel({ itemId, labs }: { itemId: string; labs: Testbed[] }) {
  const item = usePlanStore((s) => s.plan?.bring.find((i) => i.id === itemId));
  const testDay = usePlanStore((s) => s.plan?.when.from) || FIRST_DAY;
  const edit = usePlanStore((s) => s.editItem);
  if (!item) return null;
  const lab = labs.find((l) => l.id === item.labId);
  const check = checkItem(item, labs);
  const fix = "fix" in check ? check.fix : undefined;
  return (
    <div className="bpanel">
      <p className="pchat__text">
        <strong>{item.name}</strong> · {LEAD[item.delivery]}
      </p>
      {"problem" in check ? (
        <div className="bitem__panel">
          <p className="qcard__note qcard__note--warn bpanel__problem">
            <Icon name="warning" size={14} />
            <span>{check.text}</span>
            {fix && (
              <button type="button" className="bitem__fix" onClick={() => edit(item.id, fix.patch)}>
                {fix.label}
              </button>
            )}
          </p>
        </div>
      ) : item.delivery === "upload" ? (
        <UploadPanel item={item} />
      ) : item.delivery === "remote" ? (
        <RemotePanel item={item} lab={lab} />
      ) : (
        <ParcelPanel item={item} lab={lab} testDay={testDay} />
      )}
    </div>
  );
}
