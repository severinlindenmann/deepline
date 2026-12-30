# Deepline playtest plan

For each tester (about 20 minutes):
1. **5-second test:** show a screenshot of a running duel for 5 seconds. Ask: what did you see, which side are you, what would you click first?
2. **Think-aloud:** they play level 1 from the title screen. They talk, you stay silent and write down where they hesitate, what they click, what they say. Do not help unless they are stuck for over a minute.
3. **After the run:** three questions. What would you do differently next time? What did merging do for you? Would you play another sector now (yes or no, no maybe)?
4. **Numbers:** in the browser console, `window.__dl.runs()` shows each run: time, win, stars, commands per minute, commands by kind, reward picked.

Write each tester's notes into the playtest ticket. Rank problems by how many testers hit them, fix the top 3, and run the e2e tests.
