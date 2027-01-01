# Slippi Marth analysis

Scripts that read [Slippi](https://slippi.gg) replays of Super Smash Bros. Melee and work out how my Marth is doing: which moves land, how much damage each opening gets, how often I recover, and what I do off the ledge.

**This is AI-coded so far.** I picked the questions, and AI wrote the scripts.

![Two bar charts. Running grabs land 52% of the time and neutral airs 24%. Damage per opening is highest against Luigi and lowest against Falco](docs/charts.png)

*From 358 of my finished games, November 2025 to November 2026.*

## Use it on your own replays

It only looks at games where the player is `SAMA#410` and picked Marth. Change the connect code in `extract.cjs` and the character in `analyze.cjs` to yours. The per-move numbers should carry over, but the special move labels are for Marth only.

You need PowerShell 7, Node 22.24 or newer, and Python with pandas 3.0.6. Run `npm ci --ignore-scripts` once. Then give it a folder of replays:

```powershell
$batch = Read-Host 'Folder with new replays'
Get-ChildItem -LiteralPath $batch -Recurse -File -Filter *.slp | Select-Object -ExpandProperty FullName | Set-Content -Encoding utf8 next-paths.txt
node extract.cjs next-paths.txt > next.tsv
Select-String -Path next.tsv -Pattern "\terror\t"
node analyze.cjs next.tsv > next.ndjson && python report.py next.ndjson next && python details.py next > next/details.txt && python situations.py next
```

The results are saved in `next`. They include your opponents' connect codes, so git ignores them. Keep them private.

## What the numbers mean

Inspect errors before comparing. Use games.csv and the same group CSVs in baseline and next. The recent flag means October 2026 onward. Per-event tables include unfinished games flagged complete=False. Exclude those for the main comparison. In the event tables side 1 means the opponent is the victim or the subject of the event. Game columns without opp_ are your offense, except personal action counts and position. death counts stocks taken and opp_death counts stocks lost. Frames are native Slippi numbers. Use (f+39)/60 for approximate seconds since play began. Ports are zero-based.

Openings use Slippi's conversions, including trades and counterattacks. Damage sums move damage. Multi means at least two recorded moves excluding pummels. A conversion can include a reversal. Neutral uses neutral-win events only. Opening counts divided by all opposing stocks lost include uncredited deaths. Raw landing events include edge cancels that the SDK adjusts in the headline. Tech counts use knockdown and ground tech state entries.

Attack free means the previous frame was outside both conversion windows. Contact checks damage during the animation or a grab transition. Deal and take compare the first percent increases after the event. Attack and shield windows last 45 frames, L-cancel windows 25, and throw, tech, retreat and ledge windows 60. Throw windows begin on exiting the throw. Equal frames count as trades. DD requires dashes facing both ways within 30 frames. Advance means horizontal separation shrank by over 3 units in 12 frames. These are associations.

Edge events start airborne over two units beyond the estimated main stage edge within 90 frames of damage. They end at death or return to stage, including elevated landings. They include direct launches. Tagged means further damage during the trip. Special move state labels apply to Marth only. Height is a platform proxy. The first elevated landing in each offensive opening is in situations.csv. Rematches use consecutive completed games with the same opponent and starting character within 15 minutes between starts. No rank or set information is assumed.
