# VITEIA demo – kick-off video and PoC seed

Web app that shows a user working on the VITEIA TaaS portal, with the API call
visible at every step. Everything is simulated except the OpenAPI specification,
which is the first draft of the T3.3 work (deliverable D3.3).

All testbed data is fictional demo data. It does not describe any real partner facility.

## Run

```bash
npm install
npm run mock      # Prism mock server on http://localhost:4010, from openapi/openapi.yaml
npm run dev       # Vite on http://localhost:5173
```

`npm run gen:api` regenerates `src/api/schema.d.ts` from the spec (also run by `npm run build`).
The Discover map needs internet: vector tiles from OpenFreeMap, elevation from AWS Open Data.
Copy `.env.example` to `.env` to point the client at another API base URL;
set `VITE_API_MOCK=false` there for a real API, so the client sends no
mock-only headers.

## Check

```bash
npm run lint:api  # Spectral: the spec is valid OpenAPI and follows the house rules (.spectral.yaml)
npm test          # Vitest: client and store logic
```

Run both before sending a tranche for review.

## Recording mode

Every scene is a route. The space bar runs the next step of the current scene
(steps are listed in `src/director/steps.ts`); the last step moves to the next
scene. The demo opens on the sign-in screen; its one step presses the sign-in
button. `R` resets the demo, sign-in included, and goes back to the sign-in
screen, so every take starts with the same API calls. `D` shows or hides the
next step in a small hint at the bottom; it starts hidden in every build, so a recording
only shows it if asked. Captions are added in editing, not in the app. When a
button has the focus, the space bar presses that button, not the next step.

Three.js (scene 3), MapLibre (scene 1) and Swagger UI (scene 4) are split out of the main bundle.
Scene 2 preloads the 3D scene and scene 4 preloads the documentation when it
opens, so neither shows a loading state on camera.

## Structure

```
openapi/openapi.yaml      the specification (the only real piece)
src/api/client.ts         single entry point for every API call, typed from the spec
src/store/demoStore.ts    demo state shared across scenes
src/director/             recording steps and the space-bar hook
src/api/auth.ts           federation token: the federated exchange, once, before the first call
src/api/errors.ts         ApiError and the message a scene shows, shared by the client and auth.ts
src/api/log.ts            log of the API calls made, shown by the API panel
src/telemetry/useReplay.ts replays a telemetry batch in real time
src/data/proposal.ts      scripted content of scenes 2 and 3 (no LLM)
src/scenes/               one component per scene (route)
src/components/           sidebar, 3D EU map (and the flat globe it falls back to), filters and date calendar, lab card, assistant chat, test plan, API panel, 3D scene, telemetry panel, delay chart, API docs
src/data/look.ts          what the design adds to the data: lab photos, short labels, headline figures
src/data/dates.ts         the dates of the "when" filter
src/data/site.ts          positions on the site for the 3D view, and the live averages and headsets of scene 3
src/components/lazy.ts    split-out 3D scene and API docs, preloaded one scene ahead
src/styles/tokens.css     design tokens from the Figma (page Ideas, direction C "Open Lab"), light and dark
```

## How the work is organised

- Front end and back end: LD dev team.
- Design: Nastya. Until her design lands, `tokens.css` holds a temporary one;
  components only use those variables, so the swap is a change of values.
- Each API tranche is checked against the product scope before the next one starts.
- Final confirmation of the API: Ali (senior front end). Doubts on the API go to him.

## Tranches

| # | Category | Spec | Mock | Scene | Status |
|---|----------|------|------|-------|--------|
| 1 | testbeds | done | done | Catalogue (scene 1) | tested |
| 2 | bookings | done | done | Request (scene 2) | tested |
| 3 | experiments | done | done | Request (scene 2), Digital twin (scene 3) | tested |
| 4 | telemetry, results | done | done | Digital twin (scene 3), Results (scene 4) | tested |
| 5 | assets | done | done | Request (scene 2, one line) | tested |
| 6 | identity | done | done | none | ready for review |
| 7 | lists, availability, notifications | done | done | none | ready for review |
| 8 | results report and data download | done | done | none | ready for review |
| 9 | interoperability, scenario, VW security | done | done | Request (scene 2), Digital twin (scene 3): request bodies only | ready for review |
| 10 | organisations, regulatory sandbox | done | done | none | ready for review |

## Decisions taken in tranche 1

- The version lives in the server URL (`/v1`), not in the paths. Prism matches
  raw paths, so the mock server URL has no prefix.
- The mock ignores query filters and returns the whole catalogue; the client filters.
- Errors use RFC 9457 problem details.
- TypeScript is pinned to 5.x because `openapi-typescript` does not support 7.x yet.

## Decisions taken in tranche 2

- A booking reserves capabilities on one or more testbeds for a time window.
  An experiment (tranche 3) runs inside a confirmed booking. Separate resources,
  because a booking can exist without an experiment (reserved, then cancelled).
- The user sends a `QoSRequirement` (what they need); each allocation answers
  with a `guaranteedQos` (what the testbed commits to). A multi-testbed booking
  is confirmed only if every part is satisfiable; otherwise 422 with `violations`.
- Capability ids come from `GET /testbeds/{id}/capabilities`; the booking
  request references them, it does not describe hardware again.
- Scene 2 is driven by a `requestPhase` in the store so the director can
  replay it identically; the assistant's text is scripted in `src/data/proposal.ts`.

## Decisions taken in tranche 3

- An experiment belongs to one confirmed booking and can only reference the
  booking's testbeds. `steps` describe the multi-testbed workflow (order,
  testbed, role); the federation orchestrates them.
- Lifecycle as sub-resources, not status patches: `POST /start`, `/stop`,
  `/events`. Each returns 202 because the federation forwards the request to
  the testbeds and confirms asynchronously.
- Events are stimuli the user sends into the scenario (obstacle, network
  degradation). Alarms detected by the testbeds come back on the telemetry
  stream (tranche 4), not through this endpoint.
- Every call the portal makes goes through `tracked()` in `src/api/log.ts`, so
  the API panel shows the full history of the session, starting with the
  `GET /testbeds` of scene 1: before the booking, scene 2's panel shows it.

## Decisions taken in tranche 4

- Telemetry has two forms on one endpoint: a stream (`text/event-stream`) while
  the experiment runs, and a batch (`application/json`, `since=`) to replay. The
  demo uses the batch and replays it in real time with `useReplay`; the sample
  times live in the spec example, not in the app.
- Events in telemetry are what the testbeds detect (zone violation, robot
  stopped, zone cleared, obstacle detected); they are distinct from events the
  user injects. An alarm stays active until a `-cleared` event follows.
- What a testbed does about an injected event comes back in its telemetry:
  after `POST /events` the portal reads on with `GET /telemetry?since=`, and
  the results list what was detected. The mock serves fixed examples, so the
  portal names the recorded run it wants with `Prefer: example=highwayTwinObstacle`
  (telemetry and results). That header goes to the mock only
  (`VITE_API_MOCK`): a real API answers with the actual run, and a gateway
  whose CORS does not allow `Prefer` would refuse the request. The mock
  ignores `since` and returns its whole example: a sample read later
  replaces the replayed one with the same `t` and testbed
  (`src/telemetry/merge.ts`).
- Results aggregate the telemetry per testbed and overall, and state whether
  the QoS requested in the booking was met.
- The 3D scene is built from primitives; each part is a component so a GLB
  model can replace it with drei's `useGLTF`. Models are a separate decision.
- The documentation page is Swagger UI reading `openapi.yaml` itself, in a
  separate chunk downloaded when scene 4 opens and shown at its last step.

## Decisions taken in tranche 5

- Assets are glTF 2.0 only (`.glb` or `.gltf`, no external references), so
  every engine of every testbed can load them. Upload is multipart; the
  federation validates and converts, and the status moves from `processing`
  to `ready`.
- Versions: a new upload with the same `name` creates a new version; an
  experiment records the version it used.
- Visibility decides which testbeds may read the file: `private`, `booking`
  (the testbeds of the bookings the asset is used in, for their duration) or
  `federation`.
- In the demo the file is a 16-byte placeholder named `tunnel_entrance_v3.glb`;
  the mock accepts any upload. The experiment request references the asset id
  in `scenario.assetIds`.

## Decisions taken in tranche 6

- Every operation except `POST /auth/token` requires a bearer token
  (`security` at the top of the spec). The mock enforces the presence of the
  header and accepts any value.
- Two grants: `federated` for a person already signed in at a trusted identity
  provider (the portal exchanges the provider's ID token), `client_credentials`
  for services such as testbed adapters. Scopes map one to one onto the
  categories; roles are `user`, `testbed-operator`, `federation-admin`.
- Trusted providers, token lifetime and refresh belong to the security
  framework of T2.4 (SmartAvatar); the spec defines the surface only.
- The demo opens on a sign-in screen with three identity buttons (EU Login,
  national eID, your organisation; T2.4) and no username or password fields:
  the identity provider signs the person in. Each button does the same thing:
  it exchanges the ID token (`POST /auth/token`, grant `federated`), asks who
  is signed in (`GET /auth/me`), then opens the projects screen. Every other scene sends to the
  sign-in screen until someone is signed in. Both calls go through
  `tracked()`, so the API panel starts with them, before `GET /testbeds`. A
  refused token is shown on the sign-in screen. The projects screen's sidebar
  (the account block and its menu) shows the person and their organisation
  from `/auth/me`; inside a project that place goes to "All projects". The
  demo has no provider, so it sends the ID token of the spec
  example; the mock accepts any value.

## Decisions taken in tranche 7

- Lists: `GET /bookings`, `GET /experiments` and `GET /assets` return what the
  caller may see. A `user` sees their organisation's resources, a
  `testbed-operator` those on their testbeds, a `federation-admin` all of them.
  The experiments of a booking come from `GET /experiments?booking=`, not from
  a list inside the booking.
- Paging uses a cursor, not page numbers: `limit` (default 20, at most 100),
  then the page's `nextCursor` as `cursor`, until it is `null`. There is no
  `total`. Bookings are ordered by the start of their window; experiments and
  assets newest first. Filters work as for the testbeds (AND, arrays
  comma-separated).
- Availability: `GET /testbeds/{id}/availability?from=&to=` gives, per
  capability, the free quantity as consecutive slots, plus planned
  maintenance; at most 31 days per call. It is information, not a hold: a
  booking made afterwards can still get a `quantity` violation. Other
  organisations' bookings lower the counts but are not shown.
- Asynchronous operations (booking `pending`, experiment `starting` or
  `stopping`, asset `processing`) end with a `StatusChange`, read from
  `GET /status-changes`. Start and stop answer `202` with the experiment
  `starting` or `stopping`; `running`, `stopped` or `failed` comes only as a
  status change. Status changes are read as a stream (`text/event-stream`,
  resumed with `Last-Event-ID`) or a batch read from `after`, as for the
  telemetry. Changes are kept 7 days. The name keeps
  it apart from the events injected into an experiment and the events in
  telemetry.
- Webhooks are for services (CI, testbed adapters): `POST /webhooks` with an
  HTTPS URL and the kinds wanted. Delivery is at least once, deduplicated by
  `id` and signed with HMAC-SHA256 in `Viteia-Signature`; the secret is shown
  only when the webhook is created. The payload is in the spec's `webhooks`
  section (OpenAPI 3.1).
- A browser `EventSource` cannot send the bearer token, so the portal reads
  the telemetry and status-change streams with `fetch`.
- The demo scenes do not use these endpoints. The 202 of
  `POST /experiments/{id}/start` still returns `running` in the mock, because
  scene 3 starts its replay on that status.

## Decisions taken in tranche 8

- The report is `GET /experiments/{id}/results/report`, a PDF for people:
  what was tested (scenario, asset versions, booking), QoS requested,
  guaranteed and measured per testbed, metrics, event timeline and whether
  the QoS was met. It is built from the same data as `GET /results`, so the
  figures match. Tagged PDF (PDF/UA) for screen readers. `reportUrl` in the
  results now points at it; it was "format defined later".
- The data download is a third form of `GET /experiments/{id}/telemetry`:
  `Accept: text/csv`, one row per sample, one column per metric
  (`robotPosition.x` for nested values), the events of the sample in a last
  `events` column. Same endpoint and `since` as the JSON batch, as decided for
  the stream in tranche 4.
- Downloads need the bearer token like every call, and a plain link cannot
  send it: the portal fetches the file (`api.downloadReport`,
  `api.downloadTelemetryCsv`) and saves the Blob. Both answers carry
  `Content-Disposition: attachment` with a file name starting with the
  experiment id. If files grow too large for this, short-lived signed URLs
  are the next step.
- The results scene shows "Download report (PDF)" drawn only: it does not
  call `reportUrl` yet.

## Decisions taken in tranche 9

- The user's own scenario is part of `POST /experiments`, not a file type.
  The 3D content is uploaded as assets (glTF only, tranche 5); the rest is
  the `scenario` object: asset versions, `siteAssetId`, `zones`, a
  `schedule` of stimuli, a `seed` and free `parameters`. A scenario file
  in an engine's own format (a Unity scene, an Unreal level) would tie the
  experiment to one engine. If a lab needs a standard such as OpenSCENARIO,
  it can be added later as an asset format. In the product text, "upload
  their own scenario" means "upload their site model and describe their
  scenario".
- Semantic interoperability (T3.3 item 7) is `GET /vocabulary`: the terms
  for the strings that used to be free (step roles, injected events,
  detected events, metric names), each with a definition, a UCUM unit for
  metrics and a payload schema for injected events. Closed sets (domains,
  engines, capability kinds) stay enums in the spec. Terms are added, never
  renamed; a deprecated term is still accepted. Requests with an unknown
  term get 422. A metric that a testbed sends and that is not a term yet is
  kept but not aggregated, and the conformance suite reports it.
- One convention for space and time: metres in the glTF 2.0 frame of the
  site model (right-handed, +Y up, front facing +Z), zones drawn on the
  ground plane as `[x, z]`, instants in UTC. The testbed adapter converts:
  Unity is left-handed, Y up, in metres (one axis is mirrored); Unreal is
  left-handed, Z up, in centimetres; Godot has the same axes and units as
  glTF.
- VW-specific security (T3.3 item 9: protecting VW IP, managing synthetic
  data, reproducibility); the general security framework stays with T2.4.
  - IP: `GET /assets/{id}/access-log` shows the owner which testbed read
    which version, for which booking, and when it deleted its copy
    (`purged`, at the latest when the booking ends; flagged after an hour).
  - Synthetic data: the experiment manifest lists the metrics each testbed
    simulates, detected events carry `simulated`, and the report marks both.
    In the example the robot is real and the workers are simulated in the
    twin.
  - Reproducibility: `manifest` on the experiment records the vocabulary
    version, seed, asset versions with SHA-256, and per testbed the engine,
    adapter version and conformance run. To repeat a run, send the same
    scenario with `assetVersions` and `seed` from the manifest in a new
    booking. There is no rerun endpoint, because a rerun needs a booking
    anyway.
- The demo's scripted experiment request now sends `zones` and a `schedule`
  instead of `alertZones` in `parameters`, and the obstacle has a position in
  the scenario frame instead of a place name. The coordinates are those of
  `TwinScene`.

## Decisions taken in tranche 10

- The federation holds no passwords. A federation admin registers an
  organisation with the OpenID Connect issuer of its identity provider and
  the e-mail of its first `organisation-admin`. That admin invites members
  (matched by e-mail at their first sign-in), changes roles, suspends or
  removes them, and creates service clients for `client_credentials` (the
  secret is shown once). The tokens of a suspended or removed member or a
  deleted client are refused at once, which T2.4 has to support.
- New roles: `organisation-admin` and `sandbox-supervisor`. An organisation
  admin can grant `user`, `organisation-admin` and, for a testbed operator,
  `testbed-operator`. Only a federation admin can grant `sandbox-supervisor`
  and `federation-admin`. An organisation always keeps one active admin
  (409). A testbed operator operates the testbeds of their organisation
  (`Organisation.testbedIds`). New scopes: `organisations:write`,
  `sandbox:write`, `sandbox:supervise`.
- The new operations answer 403 with a problem body when the role or scope
  is missing. Older operations still list only 401 and 404; aligning them is
  left for a later pass.
- The regulatory sandbox (SO5, T3.4) has a flow but no methodology yet.
  `POST /sandbox-participations` applies (`applied`), supervisors decide with
  `/decision` (`admitted` with conditions and an end date, or `refused`), and
  `/exit` closes it (`completed`, `withdrawn` by the organisation, or
  `terminated`). The organisation can withdraw an application that is still
  `applied` as well as an admitted one, so it is not stuck waiting for the
  supervisors; it then ends `exited` with no `decision`. Entry and exit criteria are ids assessed as met or not, so
  the list can come from D3.5 (Sofia Tech Park, M16) without changing the
  API. A booking joins a participation through `sandboxParticipationId`
  (409 if it is not admitted), and supervisors can then read its
  experiments and results. Decisions arrive as status changes of kind
  `sandbox-participation`.
- Open for D3.5: the criteria themselves, whether competent authorities need
  a read-only role separate from the supervisors, whether an exit report
  (PDF) is required, and whether an organisation may withdraw its
  application before the supervisors decide (the API allows it for now).
- The demo has no scene for organisations or the sandbox.

## Decisions taken for the scene 3 visuals

- The 3D view is built from primitives and lighting only (shadows, fog,
  articulated robot, workers with helmet and vest, cones, barriers, tunnel
  portal). No external models, no new dependency, nothing to download or
  credit. A GLB model can still replace any part later.
- The view is labelled "Virtual world · <testbed>": in the project the
  view is rendered by the testbed's virtual world platform and embedded in
  the portal, next to the telemetry the portal collects through the APIs.
  Who renders it for UC4 is an open point for the kick-off.

## Decisions taken for the design (Figma, page Ideas, direction C "Open Lab")

- Source: Nastya's Figma file `VITEIA`, page "Ideas", direction C: the
  system (colour, typography, UI language) and the screens 00 Projects,
  01 Discover, 02 Book, 03 Test, 04 Validate and A1 Log in, light and dark.
  Mohamed's comments on the file decide what is left out.
- Left out, as asked in the comments: the TRL choice (Projects) and the TRL
  on the results; the mentor (sidebar box, "Book a call"); "Gold-certified
  lab"; chapters 06 "Go to market" and 07 "Stay connected"; the cost row and
  the SME voucher; the GDPR line in "Guaranteed" (not a guarantee of
  the GA; latency and frame rate are, T3.3); the 2D site plan of scene 3.
  Also left out: email/password and sign-up on the log-in screen, and the
  Assess step. The journey is Discover, Book, Test, Results.
- Themes: light and dark (`data-theme` on `<html>`, the same in the
  store). Settings (account menu) changes them; the director shows the light theme on Discover. They are the
  same tokens in two modes (`src/styles/tokens.css`): flat white and
  graphite surfaces, one accent colour for what acts (primary action,
  selection, focus). The 3D view follows the theme. A change of look lands
  in one step (transitions held for two frames).
- Contrast (Settings): Standard, Medium or High, on top of either theme,
  as Material 3 (`data-contrast` on `<html>`). WCAG 2.2: text at 4.5:1
  (AA) in Medium and 7:1 (AAA) in High; controls and the focus ring (2 px)
  at 3:1 or more. Each level is a visible step: secondary text darkens,
  panels separate from the page with a soft grey edge, tiles and fields
  are outlined, selections are tinted deeper. Nothing turns black.
- Language (Settings): a choice of seven EU languages, kept in the store;
  the demo's screens are in English only, so the page stays `lang="en"`.
- Sidebar: the account at the top (photo and name from
  `GET /auth/me`; the photo is an Unsplash stock portrait), its menu with
  Settings (theme, contrast, language) and sign out, as in Notion or
  Linear; the logo is on the sign-in page and in the browser tab. Inside
  a project, "All projects" takes the account's place.
- Journey steps (sidebar): an icon each (compass, calendar, flask, chart).
  A step opens only once the one before is finished: Book after labs are
  picked, Test after the experiment has started ("Go to the test" in the
  plan), Results after the run has stopped. Locked steps show a dashed ring,
  a lock and a tooltip saying why; finished steps keep their icon with a
  small green tick. A step once reached stays open. The director (space bar) is
  not gated.
- Book ("Tell us about your test") opens only with a lab in the request:
  Discover's button reads "Add a lab to continue" until one is added, and
  opening `/request` with none goes back to Discover. The screen starts
  with one step laid out like Discover: the labs as chips that wrap onto
  new lines (remove on hover, the last one stays; "Add labs" opens
  Discover), then four ways to
  start: tell the assistant (the Viteia mark), start from an example, upload
  a document (or try the sample), fill it in yourself. Examples are cards of text in
  a grid; one opens to read in full, then "Use this example" makes it the plan
  and goes straight to the booking (or to the chat, as "Use and add labs",
  when the labs picked can't run it), or "Edit in chat" puts the example, written out as a description, in the
  message box to change before sending (the assistant takes the success
  criteria it names). Picking a way opens one conversation
  column, like a chat with Claude. Once the assistant has a draft (from a
  description, a document, an example, or nothing for "Fill it in
  myself"), it asks about the plan one question at a time
  (`src/plan/questions.ts`): goal, what is tested, what the user brings,
  the labs (only when
  they fall short; an answer can add a lab), the course, the problems
  caused on purpose, when it passes, the data wanted back, the dates. Each
  question has a few answers to pick (the draft's own first, marked
  "Suggested"; 1–4 on the keyboard), several to tick where that fits, a
  box for one's own words (the message box answers too), and "Skip to
  the summary" (the suggestions for the rest). At the end the plan is a
  summary card; a row asks its question again ("Change").
  What the user brings ("What I'm bringing", `src/plan/bring.ts`): their
  software, AI model, 3D model or digital twin, XR app, data or physical
  device. First "What are you bringing, and how should it get there?"
  (the drafted things ticked and marked "AI-drafted", kinds to add, or own
  words such as "my drone, and its flight software as a ROS 2 package");
  then one question per thing: upload it, connect it remotely, ship it or
  bring it in person, to which lab. The assistant suggests the lab ("Sofia
  Robotics Lab fits best: it has the test track") and checks every answer
  against it: an option a lab can't take shows why in amber ("Oulu can't
  host physical robots, send it to Sofia instead"); picked anyway, the
  question comes back with that line. A format the labs don't take is
  flagged with the one to convert to (PyTorch → ONNX; accepted: glTF 2.0,
  OpenXR / Unity / Unreal / Godot, container image, ONNX, ROS 2 package,
  CSV / JSON). After each answer the conversation shows what to do next:
  an upload box (now or later, not final yet), connection details with
  "Test connection", or the lab's address with "Arrive by" and the
  reminder date. Who can see the files is said once per question. On the
  booking it is a "Bringing" row; once booked, "Before test day": a
  checklist (uploaded and installed, connection tested, arrived at the
  lab) and "Start testing" waits until every line is green. All simulated
  with timers: uploads take a few seconds, the first connection test fails
  (nothing runs on the user's side yet) and the next passes, a parcel
  arrives a few seconds after "Mark as shipped". "Continue to
  booking" sits above the message box. The page scrolls, not the chat:
  the scrollbar is on the screen's edge, the breadcrumb and the message
  box stay in place. The breadcrumb leads back to the ways to start,
  where the plan in progress can be picked up again (`src/components/plan`,
  `src/plan`, `src/store/planStore.ts`). Everything
  in the plan is simulated in the front end; "Continue to booking" turns it
  into the `POST /bookings` request. The chat and the booking are centred
  columns at a reading width. The booking reads like a checkout
  (`TestPlan`): the test on top, then labelled rows (labs with a small
  photo, when, guaranteed) split by hairlines, and a footer with the next
  step only. "Confirm booking" runs on by itself when everything brought is
  already at the labs: it books, hands the files to the labs, starts the
  experiment and opens the test, the button naming the step under way
  (otherwise it books and stops on the checklist); a failure stops it there, with the error and "Start
  testing" to try again. Its breadcrumb works in every state: before
  booking it goes back to change the plan (an example taken as it is
  reopens that example, to read; "Adjust plan" opens the chat); once
  booked it shows the plan, the example or the first step to look at
  only, with "Back to booking".
- Sign-in: the three identity buttons over a slowed, veiled video of a lab
  robot (`public/video`).
- Projects (00), after the sign-in, without TRL and mentor. "Create project"
  sets the Discover filters from what is being tested; it is front end only
  (the API has no projects). The director's first step opens the tunnel
  project.
- Discover: a 3D map of the EU (MapLibre, `EuMap.tsx`): OpenFreeMap vector
  tiles (OpenStreetMap data), relief from AWS Open Data elevation tiles,
  countries outside the EU under a veil. The credits stay written out in the
  corner, as the OpenStreetMap licence asks. Labs are photo pins, only those
  that match the filters. The opening flight plays once per project. Without
  WebGL the flat globe (`TestbedMap.tsx`) is used.
- Filters as a sentence: capabilities, longest delay and when. "When" has a
  date-range calendar; it is chosen but does not filter yet, as the
  catalogue has no availability.
- Working, but not used in the recording: "Create project", the assistant's
  input (it always answers with the scripted proposal), "Add to your
  request" and "Book N labs" (they do not change the proposal), pause (the
  replay only, no API call), "Run again" after a stop (it calls
  `POST /experiments/{id}/start`, which the spec allows only from `created`
  or `paused`; the mock answers 202 anyway), the scene 3 view toggles
  (robot camera, full screen).
- Drawn, without a function: search, bell, "Explore labs",
  "Adjust", the assistant's suggestions, "Share with your team",
  "Download report (PDF)".
- Scene 3: the 3D view fills the screen. The run card, open at first,
  plays the plan's steps as scenarios one after the other
  (`src/scenes/scenarios.ts`: each gets its share of the 30 s replay, in
  proportion to its length in the plan): its title is the scenario
  playing ("Scenario 2 of 4"), then a segmented bar and the list, done
  ones checked, the one playing with its own progress, the conditions
  caused in it (amber while they act) and the events that happened in it.
  Hovering a scenario (or focusing it) shows "Run from here" in place of
  its time: the simulation plays again from that scenario's start (a
  stopped run is started again first, `POST /start`); on touch screens
  the link is always shown.
  Folded, a short note says when one scenario hands over to the next. The
  3D scene itself stays the tunnel robot's, whatever the plan. The dock
  has no "Live data" button: the live data panel stays closed. The view
  switch keeps the VR part in view: "View in VR · 2 headsets", the XR
  headsets receiving the stream at the last reading (`headsetsConnected`),
  amber when fewer are connected than booked ("1 of 2 headsets"); the VR
  dialog says the same. Live figures are judged on the average so far against the
  QoS of the booking, as the results are; the last reading is in the
  tooltip. The booking is the one in the store (made from the plan: its
  headsets are counted from the XR resources, its targets are the QoS),
  with the scripted one as the fallback; a plan without VR or without a
  frame-rate criterion is not graded on them. "What's happening now" shows the three latest events. The robot
  camera is a photo tile, closed when the scene opens (the photo does not
  match the twin); its toggle shows it. The robot carries no label: its
  speed and state are in the side panel.
- Scene 3, the obstacle: "Add an obstacle" drops the rock on the robot's
  route at the tunnel entrance (x 10.5, before the tunnel mouth at 11 m).
  The robot detects it and stops 1 m before it at 00:30, as the telemetry of
  the API says (`GET /telemetry?since=` after `POST /events`); the run card
  lists the obstacle and the stop under the scenario they happened in. The
  place is fixed because the mock's recorded run is: the robot meets the
  rock at the end of the scenario whenever it is added, after the red-zone
  stop, so the two stops never overlap. In the recording, add it once the
  worker has left (00:26): it lands about 5 m ahead of the robot (about 3 m
  at 00:28). Stop the experiment only after 00:30, once the run card shows
  the stop: the results report it either way. One obstacle per run, and
  none after 00:30; a rerun from before the obstacle goes back to the run
  without it. The results are then those of the run with the obstacle:
  5 events detected, the robot stopped safely twice.
- Results: "What happens next" keeps only the Technical Advisory Board
  review; the certificate is left out (nothing in the API issues one). The
  verified card shows the per-testbed figures and the conformance suite.
- "Behind the portal" keeps the prototype's calls, with what each one did in
  plain words (`src/api/explain.ts`); it can be folded. In scene 3 it shows
  the latest calls; in the results only the calls, as the documentation
  comes next. The documentation opens as a sheet over the results.
- Fonts as in the Figma, self-hosted with `@fontsource`: Bricolage Grotesque
  (headlines), Instrument Sans (text), DM Mono (labels and data). Icons are
  Phosphor (`@phosphor-icons/react`), mapped to the names the app uses in
  `icons.tsx`.
- Photos: the Figma's stock library (Unsplash, free licence), placeholders
  until the partners send photos of their labs. Limerick, Lisbon, Nicosia
  and Berlin: public-domain / CC0 photos (Wikimedia Commons, rawpixel). The
  sign-in video is from Pexels (free licence).
- The 3D view keeps its primitives with a light and a dark palette
  (`LIGHT` and `DARK` in `TwinScene.tsx`); work zones turn warning amber
  when a person walks in.
- The logo next to the name is drawn after the Figma symbol (lab V), not
  exported from it: replace `BrandMark` with the exported SVG once final.
