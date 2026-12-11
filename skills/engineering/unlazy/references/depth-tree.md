# Depth tree, passes and token economy

Moved from SKILL.md on 11 Dec 2026 to keep the skill body short. Read when decomposing a task or running orchestrated mode.

## The Depth Tree, v2

Created by Leonxlnx. In v2 the tree is a decomposition tool, not an effort multiplier; measured runs showed models treat the old arithmetic as a dial anyway. What depth buys you is structure:

1. **Split at natural joints, N layers deep.** Layer 1 is the task. Leaves are where work happens.
2. **A leaf is a real unit of work**: ten or more minutes of focused effort, one coherent deliverable. If your leaves come out smaller, you went one layer too deep; back off.
3. **Contracts before fan-out.** If leaves touch shared surfaces, write the interfaces, data ownership and naming into `PLAN.md` first. Deep effort that does not integrate is waste.
4. **Branches get gates too.** Every internal node gets an integration gates file: children merged, interfaces match, cross-checks pass. Thirty-two finished leaves can still be a broken product; branch gates are where that is caught.
5. **Effort per leaf comes from its gates**, not from N. A leaf is finished when its gates file is fully checked with evidence, or a full improvement pass finds nothing, whichever is later.

Scale guidance: tree 2 or 3 for a feature, a bug hunt, a document, solo mode. Tree 4 or 5 for a subsystem or serious refactor. Tree 6 or 7 for an entire project built to a high bar, orchestrated, with leaves mapped to disjoint work units and parallelized where the harness allows.

## Work each leaf in passes

1. **Implement completely.** No placeholders, no TODO, no "rest as exercise".
2. **Re-read as a domain expert.** Name the cheap version of each part, replace it with the good version.
3. **Hunt defects.** Edge cases, correctness, performance, the tells that something is fake. Fix what you find.
4. **Polish that costs nothing.** Tuned constants beat new features.

A pass that produces no improvement, plus a fully checked gates file, is the only finish line.

## Token economy

Discipline is not maximalism, and enforcement should be nearly free. The rules that keep this skill cheap, expanded in [references/token-economy.md](references/token-economy.md):

- Checks run as shell commands, not as you re-reading everything you wrote.
- Evidence is capped: the deciding lines of output, never full logs.
- In orchestrated mode, a leaf brief is the contract plus its gates file, never the parent's history.
- Append to `PLAN.md`'s status log, do not rewrite the file.
- Mechanical leaves go to a cheaper model or lower effort where the harness allows it.
- Below roughly half an hour of work, stay solo; subagent overhead only pays for itself on real builds.

