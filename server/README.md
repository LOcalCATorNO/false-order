# FALSE ORDER · room protocol v1

Node 20+ (tested with Node 24), no backend packages or external accounts. From the project root:

    node server/http.mjs
    node --test server/*.test.mjs

The default endpoint is http://127.0.0.1:8787. Build the client separately. If dist/index.html exists the server serves that build and its assets. Otherwise it serves root index.html, web/ and assets/ if present. No cross-origin browser API is enabled. A Vite dev proxy should forward /api to 127.0.0.1:8787 without changing Host. For explicitly authorized LAN testing, bind HOST to the appropriate LAN interface. Use HTTPS through a reverse proxy before deploying on a public network. No production service or relay is provisioned. Everything is held in one process: restarting it ends the rooms. Do not log or publish tokens.

## Clients

- POST /api/rooms with {version:1,name}; POST /api/rooms/CODE/join with the same body. Both respond 201 with {code,playerId,token,matchId,version}. Names aren't credentials. Join codes are case-sensitive on the wire; normalize input to uppercase.
- For all member requests use Authorization: Bearer followed by the personal token and POST bodies with Content-Type: application/json. Keep the token per tab (sessionStorage), not in URLs or localStorage shared by tabs. Use plain text nodes for player names and discussion.
- GET /api/rooms/CODE/state returns a personalized view, serverTime in epoch milliseconds, revision and lastSeq. Poll every 0.5–1s while active. Any member request counts as a heartbeat. Reconnect with the same token; 60 seconds without requests forfeits a non-host seat (or closes the room if the host left).
- POST /api/rooms/CODE/command with {seq,matchId,type,...payload}. Serialize commands; start at lastSeq + 1 and increment after every 200 response, including a rejected command. For a lost response retry the SAME body and seq. Duplicate of the latest command returns its original result; stale/future numbers return 409. Never submit the actor, side, scores, positions or clock. Accepted and normal rule-rejected commands return 200 {seq,matchId,accepted,reason,authoritative_revision,server_tick}; malformed HTTP/session/sequence issues return a non-200 {error}. Refresh the view after a response. After rematch use its NEW matchId, not a fresh seq.
- HTTP GET /api/health returns {ok:true,version:1}. Match rules run at a nominal 20 Hz. No public room browser, client-side authority or role feed.

## Commands & projection

| type | payload | rule |
|---|---|---|
| ready | value: boolean | lobby only; each player including host |
| start | — | host, 5–10 ready players |
| travel | to: station ID | neighboring station; arrive after 1200ms, only server applies arrival |
| task | task: task ID, answer: integer[] | same station, correct solution, one completion per shared crew task or personal agent simulation |
| disrupt | kind: lock / signal / mark | agent, same station, 45s cooldown; effect telegraphed for up to 12s |
| clear_effect | — | any active player at affected station |
| meeting | — | atrium only; 2 calls per player, global cooldown 90s |
| chat | text: string, 1..240 chars | active players in meeting discussion |
| vote | target: player ID or skip | one vote per active player, in voting phase |
| evacuate | — | dock, delayed public meter at 100 |
| evac_vote | yes: boolean | one per active player; strict majority before 25s, retry after 15s |
| rematch | — | host at results; starts fresh lobby and changes matchId |

Main snapshot keys: code, matchId, host, phase, serverTime, revision, endAt, callAt, evacAt, progress, players, you, effect, meeting, extraction, result, log, lastSeq. Players carry id,name,ready,active,station,job,travel (null or {to,at}); only after results do they carry side. You contains id,side,job,calls,abilityAt,tasks. Meeting contains at,caller,stage,cast,voted,excluded,chat; chat entries carry id,text,at. No individual ballots are broadcast. Result is {winner:staff|agent|null,reason}; null winner means host_left. For agenda timings use serverTime not wall time on the client.

Six logical stations: atrium ↔ archive/lab/relay; workshop ↔ archive/lab/dock; relay ↔ dock. Twelve shared assignments worth 120 points total. Every active employee may do unfinished assignments so one idle employee cannot block recovery. Agents get personal, non-scoring copies. Task prompts appear in you.tasks only at the local station. sort: bin index for each card's mark; pair: right-side index for each left symbol; sequence: replay displayed symbol indexes. Progress is delayed 5 seconds and capped at 100. Roles are distributed independently of profession: one agent at 5–6, two at 7–10. Timed meetings have 10s intro, 45s discussion, 25s voting, 5s ballot display unless a victory condition ends the match immediately. Skip or tie never excludes. The server evaluates extraction or final agent exclusion before agent parity or 30-minute timeout. A completed result is immutable except for explicit rematch.

## Boundaries of this slice

The site is not the entire GDD. Movement is authoritative station-to-station, not continuous multiplayer XYZ, collisions or line-of-sight. The three puzzle types are implemented in rules; unimplemented puzzle types, world items, personal orders, voice, non-meeting character disappearance, persistent accounts, high availability and production load testing are not claimed. No Steam/Godot integration. HTTP tests use real sockets and isolated bearer sessions, with an injectable clock to cover meeting timers; this is not evidence that five human browsers have playtested the experience.
