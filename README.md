# Battle for Territory — Render Edition

Same Race Edition UI and 46-card bank, with a Node.js HTTP server instead of Python. No npm dependencies.

## Render deployment (free plan)
1. Create a new GitHub repository and upload these files into its root (include render.yaml and .gitignore). Do not upload game_state.json or any keys.
2. In Render, choose New > Web Service, connect that repository, select Node runtime, Free plan, Build Command `npm install`, Start Command `npm start`.
3. Add environment variable `ADMIN_KEY` in Render's dashboard. Use a strong random password of at least 16 characters, preferably 24+ URL-safe letters and numbers. Do not share it or commit it to GitHub. Optionally use New > Blueprint instead and choose this repository; enter the same secret when prompted.
4. Open the assigned Render URL. Teams use the root URL, and enter the six-character codes from the instructor dashboard. Instructor opens the root URL followed by `/#admin=YOUR_PRIVATE_KEY` (replace the placeholder). Projector: `/#projector`. Use only fictional team names; do not store student personal information.
5. Start the race, review submissions, reject incorrect answers and approve correct answers. Move to Round 2 when ready. Use the Print activities tab for paper cards and answer keys.

## Manual winner override
In Race dashboard, select a tribe under Declare a winner manually and confirm. This ends the race, announces the chosen winner on all connected student and projector views, and preserves territory counts. The instructor can change the winner after ending or restore the automatic territory-based result without reopening play. Reset clears the override.

## Important
Free Render web services sleep after inactivity, can restart, and erase files on restart or redeploy. The instructor key stays in the environment, but the active race and team codes may reset. Open the site before class and test from two devices. For persistent state, use a paid persistent disk and set STATE_FILE to a file on that disk, e.g. `/var/data/game_state.json`. Do not rely on the free plan to preserve grades or attendance. No payment plan is automatically enabled by this project.

Local optional testing: install Node.js 20+, run `npm start`, and use the printed local instructor link. Run `npm test` for server workflow tests. Students never need Node or Python installed.

## Instructor upgrades

The Question bank tab supports editable text, images, response formats, options, keys and rationales, new/duplicate/delete activities, JSON backup and restore. Edit before or after the race. The synchronized countdown is independently controlled by the instructor; zero does not automatically end the race. Game setup supports optional per-tribe celebration artwork. Every display shows the winner celebration; dismiss locally to return to the board. Export bank backups because free Render file storage can be reset.
