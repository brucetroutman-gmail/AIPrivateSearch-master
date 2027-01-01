# AIPrivateSearch Tester Instructions

**Version to test**: 22.61 or later · **Run**: `D-001 Baseline` (14 Test Collections queries × 3 models)

You will reinstall AIPrivateSearch, run one scored test set and transfer the results to the shared test
database. Allow about 1.5 hours: the install and model downloads take 20–40 minutes, and the test run took
about 40 minutes on an M4 Mac mini with 16 GB.

You need from the owner, privately: the **`.env-aips-db`** file and the **tester password**.

**Your Mac**: 16 GB of memory or more. The largest model (gemma4:12b) uses about 8 GB while it runs;
with 8 GB the run will be very slow or fail. Keep the Mac plugged in and set it not to sleep during the run.

---

## 1. Uninstall

If AIPrivateSearch is not installed, go to step 2.

1. Quit AIPrivateSearch's Chrome window.
2. Open **AIPrivateSearch** from Applications. Choose **Update**, then **Uninstall**, then confirm.

This deletes the whole `/Users/Shared/AIPrivateSearch` folder: settings, accounts, the `.env-aips-db` file,
logs and any collections you added yourself. Copy any of your own documents out of
`/Users/Shared/AIPrivateSearch/sources/local-documents/` first. Ollama and its downloaded models are kept,
so the reinstall does not download them again. Google Chrome is not touched.

Do **not** run the file `uninstall-aiprivatesearch.sh` if you find it: it is a developer script that also
removes Ollama, all Ollama models and Google Chrome with your Chrome profile.

## 2. Install

1. Download **AIPrivateSearch.dmg** from the AIPrivateSearch website's Download page (or the link you were
   given), open it and run the installer.
2. Let it finish. It installs Node.js and Ollama if needed, downloads the latest AIPrivateSearch and pulls
   the models it uses (gemma4:12b, qwen3.5:4b, ministral-3:8b, granite4.2:3b, nomic-embed-text).
   The first download is about 20 GB.
3. When AIPrivateSearch opens, check the footer says **v22.61** or later.

## 3. Set up the tester account

1. **Activate** the Mac with the customer email **`bonnie.troutman@gmail.com`** when the app asks. This
   creates the Mac's own admin login.
2. **Database file.** Copy the `.env-aips-db` file you were given to `/Users/Shared/AIPrivateSearch/`
   (the same folder as `.env-aips`). In Terminal, make it private:
   `chmod 600 /Users/Shared/AIPrivateSearch/.env-aips-db`
3. **Tester login.** Log in as the Mac's admin, open **Manage → User Management** and add the user
   **`adm-prem-test@a.com`** with the tester password. Role and tier do not matter.
4. Log out and log in as **`adm-prem-test@a.com`**. A **Test** menu appears.

If a Test page says "Database not configured", the `.env-aips-db` file is missing or in the wrong folder.

## 4. Run D-001 Baseline

Do not process, re-process, re-benchmark or edit the `Sample_*` collections first: they ship ready, and
every tester must test the same collections with the same settings.

1. Open **Test → Run → Documents** (the Test Collections page).
2. **Test Category**: replace the text with exactly **`D-001 Baseline`**. The page remembers the last
   category, so check it even on a new install.
3. Models: tick **Select All** (gemma4:12b, qwen3.5:4b, ministral-3:8b). Score model: **granite4.2:3b**.
4. Tick **Select All Tests** (14 queries in 4 collections).
5. Press **▶ Execute Selected Tests**. Stay on the page until it finishes: do not reload it, open another
   page in that tab or let the Mac sleep. Each result shows a score and a ✅ database badge.
6. When it finishes, press **📋 Copy Results** and paste the text into your email to the owner.

If a test fails (no score, or no ✅ badge), note its code and the message, let the run finish, and report it.
Do not re-run it under `D-001 Baseline` after transferring (see below).

## 5. Transfer the results

Results are saved first to a holding table; the analysis pages only see them after a transfer.

1. Open **Test → Transfer → Transfer to Test Results**.
2. **Test Category**: `D-001 Baseline`. **PC Code**: your Mac's code. The list shows the code of every
   tester whose runs are waiting, not only yours; if more than one is listed, ask the owner which is yours
   before you press Transfer. Choosing another tester's code moves their runs, and can replace their results.
3. Press **Transfer**. The confirmation should say it moves **42** runs (14 queries × 3 models) and deletes
   **0**. If the numbers are different, press Cancel and ask the owner. Otherwise press OK.

Transfer **once**. A transfer replaces everything already transferred under that Test Category from your Mac.
If you run anything again later, use a new Test Category (for example `D-001 Repeats`), never
`D-001 Baseline`, or your first results are replaced.

## 6. Report

Email the owner:

- the **Copy Results** text,
- your **PC Code**, Mac model, chip and memory (Apple menu → About This Mac),
- anything that failed or looked wrong, with the test code (for example `t27613114321`) and the message.

## What the scores mean

Each answer is scored by a small AI judge (granite4.2:3b) for accuracy, relevance and organization. The
scores are useful for comparing models and Macs: since v22.61 a given answer gets a steady score (within a
few points) instead of jumping between 67% and 96%.
They do not prove an answer is correct: the judge has given correct answers about 67–78% on some queries
(M1, HR2, L3). Speed, tokens per second and memory use are measured directly and are exact.
