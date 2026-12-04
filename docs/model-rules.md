# How Future Thinking Studio calculates

The rules the simulation follows, complete and in plain words. For trainers and participants who want to
know why a model behaves as it does, and for the studio's assistant, which reads this document when it
explains a model. Nothing happens in a simulation that is not described here.

## Two faces, one rule

A model can be built without a single number. Every variable has a starting value on a slider from low to
high, and every arrow has a polarity (+ or −), a strength (weak, normal, strong) and a delay (none, short,
long). That is enough to draw a causal loop diagram and run it.

Behind the **ƒx** button the same model shows its exact values: a unit, a starting value as a number,
limits, the exact effect of each arrow in percent, the exact delay in time units, and formulas. The simple
choices are not a separate, rougher model: each one stands for a fixed exact value, listed below, and ƒx
only lets you replace it. A model built in the simple face and one built with ƒx run on the same rule.

## Variables

Every variable has a **role**:

- **Endogenous** variables are determined inside the system by the arrows that point at them. Only they
  can be part of a feedback loop and change by themselves during a simulation.
- **Policy variables** are set by you: a choice, such as a marketing budget or a pricing rule. Strategies
  set them.
- **Exogenous variables** come from outside the system, such as market demand or client budgets. You
  cannot steer them; scenarios set them.

A policy or exogenous variable with no arrow pointing at it is a **constant**: it keeps its value during the
simulation unless a pulse moves it. One that does have arrows pointing at it is computed like any other
variable with causes.

A variable with causes is of one of three **kinds**:

- A **level** is a plain variable: no unit and no formula. It is how a causal loop diagram reads, and a new
  variable is a level. It sits between 0 and 100, with 50 in the middle, and follows where its causes push
  it at once. In a causal loop diagram only stocks and delays (//) hold time, so one level in every loop
  without a stock accumulates instead: it fills and drains like a stock (see Feedback loops).
- A **stock** accumulates. Clients, cash, knowledge, inventory. It changes through what flows in and out per
  time unit, and keeps what is in it even when its causes fall back. Mark a variable as a stock when
  something really piles up.
- An **auxiliary** follows its causes directly, the exact rule of system dynamics. A variable becomes an
  auxiliary when it gets a unit or a formula behind ƒx: crowding as customers above capacity, revenue in EUR.
  It keeps nothing itself: when its causes fall back, it falls back with them.

## Values

A value is a real number in the variable's own **unit** (clients, EUR, hours). A variable without a unit is
an **index** from 0 to 100: 50 is the middle, 100 is high. An index stays between 0 and 100 unless it is
allowed to grow above 100 behind ƒx ("May grow above 100"). The slider covers 0 to 100; ƒx takes any number.

A variable's **scale** is where its bar on the card is full and its value reads "very high": its maximum if
it has one, otherwise 100 for an index, or twice its starting value for a variable with a unit. Values beyond
the scale are shown, never cut off: a card reads, for example, "Very high ×3.2".

## Arrows

An arrow says that a change in the cause changes the effect. Its **polarity** says the direction: a same-direction
arrow (+, or s in Senge's notation) moves the effect the same way as the cause, an opposite arrow (−, or o) the
opposite way. Polarity never means good or bad, so the studio does not call arrows positive or negative. Settings
choose which marks the arrows show.

What an arrow does depends on the kind of variable it points at.

**Into a level**, the arrow reads how far its cause sits above or below the middle, and pushes the level that
far from its starting value, times its percentage. A cause at the middle pushes nothing; a policy variable at
80 pushes its effects up from the very first moment, one at 20 pushes them down. Through a delayed arrow that
push arrives only after the delay (see Delays).

> level = its starting value + Σ (± percentage × (cause − cause's middle))

The level that **accumulates** in a loop without a stock (see Feedback loops) does not jump there: it moves
by the same push per time unit, divided by 4, and keeps what it has gathered. In a model whose time runs
slower (see Pace) that 4 is stretched with it.

> change of an accumulating level per time unit = Σ (± percentage × (cause − cause's middle)) / 4

A cause with a unit counts by how far it moved from its starting value, as a share of its scale. A level stays
between 0 and 100.

The percentages for a level are above 100 % on purpose. Around a reinforcing loop each arrow passes on a
little more than it got, so the loop grows until it fills up (or empties) at 100 or 0. Around a balancing loop
the same arrows pull back, so the loop moves smoothly to where nothing pushes any more, without overshoot,
and closes the whole gap to its goal. Only a delay in the loop (//) makes it overshoot and swing.

**Into an auxiliary**, the auxiliary starts at its own starting value and moves with every change in its
causes, measured from the causes' starting values in the model. The percentage says how much of a change
comes through: at 100 %, a cause that rises by 10 makes the auxiliary rise by 10 (or fall by 10, for an
opposite arrow).

> auxiliary = its starting value + Σ (± percentage × (cause − cause's starting value))

**Into a stock**, a share of the cause flows in per time unit, or flows out for an opposite arrow. A cause
with a unit pours in its own value: at 10 %, 70 clients a month add 7 clients every time unit, for as long as
it stays at 70. A cause that is an index pours in its distance from the middle, like it pushes a level: at
50 it pours nothing, so a stock fed by causes at rest stays at rest; at 70 it adds 2 every time unit, and at
30 it drains 2. An index with "no ceiling" ticked has no middle, so it pours in its distance from its own
starting value instead, the way a level reads it: at its start it pours nothing, above it fills, below it
drains (B-079). One exception: a stock that a limit arrow leaves is a resource that gets used up (see Limit
arrows). Into it an index cause pours only while it sits above the middle; below the middle it pours nothing,
so the stock never drains back by itself.

> change of the stock per time unit = Σ (± percentage × cause), with an index cause counted from its middle (cause − 50), or from its starting value when it has no ceiling; into a stock that a limit arrow leaves, max(0, cause − 50)

The simple strengths stand for these percentages:

| Strength | Into a level | Into an auxiliary | Into a stock (per time unit) |
|---|---|---|---|
| Weak | 110 % | 50 % | 5 % |
| Normal | 130 % | 100 % | 10 % |
| Strong | 160 % | 200 % | 20 % |

Behind ƒx you can set any percentage instead.

**Delays.** An arrow with a delay passes on a smoothed version of its cause (a first-order exponential
delay): after the delay time about two thirds of a change has come through, and the rest follows gradually.
Short is 3 time units, long is 6; behind ƒx you can set any number of time units. Delays are a main source of
surprising behaviour: in a balancing loop they cause overshoot and oscillation. Even a short delay does: a
balancing loop through an accumulating level with a short delay overshoots its goal by about a quarter of the
step and swings back below it before it settles (a short delay of 2 left only the first overshoot visible). On the canvas, marks across
an arrow show its delay.

A delayed arrow **starts empty**: at the start nothing is under way through it, so its effect arrives only
after the delay, like an order that still has to be delivered. Into a stock it adds nothing at first; into a
level it pushes nothing at first; into an auxiliary it passes on its cause's starting value in the model.
A formula has no value that means "nothing", so a delayed arrow into a formula also starts from its cause's
starting value in the model: the formula starts from the model's own numbers. A strategy or scenario that
sets the cause differently reaches the effect only after the delay, through any kind of arrow. The delay of
1 time unit that closes a loop of auxiliaries (see Feedback loops) is technical and starts full.

**Pace.** The 4 above, the short and long delays, the delay of 1 that closes a loop of auxiliaries and the share
per time unit that flows into a stock are the model's clock. A new model runs that clock as written: it is the
pace at which a balancing loop settles, a delay makes a loop swing and the archetypes show their shape within a
run of a few years. A reinforcing loop has little room on that clock. Two variables at normal strength double
their distance from the middle in less than two time units, so a push of 10 fills the scale by month 5 of a
24-month run, and a variable started at 75 by month 2: the chart shows a wall at 100, not a curve that
accelerates.

When a variable reaches 0 or 100 within the first 40 % of a run, the Simulate step says so in one sentence and
offers **Slow down time**. That sets the model's pace so the first variable reaches its edge at about 60 % of
the run (at most 20 times slower), with the same pushes, and every time constant above stretches together:
4 times slower turns the 4 into 16, a short delay into 12 time units and 10 % into a stock into 2.5 % per time
unit. The arrows and strengths do not change, so the loop keeps its proportions; it only gets room. On a new
24-month model a push of 10 then needs 4.2 times slower and a variable at 75 14 times slower. **Normal speed**
undoes it, and the model panel shows the pace next to the horizon. Behind ƒx the pace is exact: "pace set for a
run of *n* time units" means the clock runs as written at that horizon and proportionally slower at a longer
one, so a longer horizon then stretches the whole clock with it. A delay time or a percentage typed behind ƒx on
an arrow is exact and never stretched. Slowing time is a choice for one model; the starters and the reference
cases run on the clock as written.

**Limit arrows.** Any arrow can be set to *limit* instead of *push*. A limit arrow does not push its effect up
or down; it leaves the effect less and less room to grow as the cause approaches its maximum. Whatever else
makes the effect grow is multiplied by the room that is left:

> room = 1 − (cause − cause's minimum) / (cause's maximum − cause's minimum), between 0 and 1

For an index that is 1 − cause / 100: at 0 the effect grows freely, at 50 it grows at half speed, at 100 it
stops growing. This is the logistic brake of S-shaped growth (Sterman, *Business Dynamics*, ch. 9): a
reinforcing loop with a limit arrow on it grows ever faster at first, then ever more slowly, and levels off
below the top, an S-curve. The limit only brakes growth: a decline passes untouched, so a limit on its own
never makes the effect fall. Several limits into one effect multiply. The direction (+ or −) and the strength play
no part in what a limit does; in loops a limit always counts as opposite, because it always brakes, so a loop through
it is balancing. In such a balancing loop without a stock, the effect of the limit is the level that
accumulates (see Feedback loops). A limit whose cause has no maximum (a unit without a set maximum) leaves
full room; behind ƒx a formula reads the cause by name, so there the formula decides.

Growth with a limit overshoots only when something else pushes it past the plateau: a limit behind a long
delay is felt late, so the effect runs further before it stops, and only a limit that **erodes**, through
another arrow that pushes the effect down while the limit holds growth back, turns the S-curve into overshoot
and collapse. A resource that can run out belongs in a stock: in a diagram without stocks nothing is used up.
Draw it as what has been used up (*Resource used up*), fed by the activity that uses it, and let it be the
cause of the limit arrows on that activity: the more is used up, the less room is left.

**A stock that a limit arrow leaves is used up and does not refill by itself.** Into such a stock an index
cause pours only its distance above the middle; at or below the middle it pours nothing, where into any other
stock it would drain it. Use of a non-renewable resource only ever adds to what has been used up (Sterman,
*Business Dynamics*, ch. 9: the resource has an outflow driven by use and no inflow; Hardin, 1968). Without
this rule a commons recovers as soon as its users have collapsed below the middle, and boom follows bust in
an endless cycle. Regrowth, where a resource does renew, is an arrow of its own: an opposite arrow from a
regrowth variable into *Resource used up* still drains it, while regrowth sits above the middle. A cause
with a unit keeps the plain rule. The conformance matrix (docs/conformance.md) shows limits to growth with
a limit arrow as an S-curve, and tragedy of the commons with the resource drawn this way as a rise, a
collapse and a lasting low.

## Limits

By default a variable cannot go below zero. An index (no unit) cannot go above 100; a variable with a unit has
no upper limit. Behind ƒx you can set a maximum, set a different minimum, tick "May go below zero" (for cash
that can go into overdraft, say) or, for an index, tick "May grow above 100". A stock at its limit takes no
more in that direction, and neither does an accumulating level; any other level or an auxiliary at its limit
stays there.

An **empty stock** stops falling, but the variable that drains it does not know that. Every arrow into a
stock works on its own, so the studio cannot tell a transfer (sales move goods from the shelf to the till)
from two separate effects of one cause (a fix that helps A and hurts B). The variable keeps its value, and
its other arrows keep working: *Spending* that drains an empty *Cash* still adds to *Purchases*. When the
outflow is a real transfer, let the stock limit it with a formula, such as *Spending* =
`min([Planned spending], [Cash])` with an arrow from *Cash* to *Spending*. Then the outflow shrinks as the
stock empties, and the other stock gets only what was really paid out.

Beyond that the studio puts no ceiling on anything. A stock with a unit, or an index allowed above 100, keeps
growing in a reinforcing loop with nothing to stop it; if it should level off, the reason has to be in the
model, as a limit or, better, as a balancing loop that can be seen and discussed. The one exception is
technical: a value that runs away beyond a billion is held there so the numbers stay finite. It only means
"runs away".

## Formulas

Behind ƒx an auxiliary can carry a **formula** instead of using the percentages on its arrows. A formula
computes the auxiliary from its causes:

```
[Active clients] * [Churn rate]
max(0, Clients - Capacity * 0.8)
if(Quality < 40, 0.2, 0.05)
```

- **Names** are written as on the canvas, in square brackets when they have more than one word. Case does
  not matter. Brackets also work around a one-word name: `[Price]` reads exactly like `Price`, and clicking a
  variable under the formula field always inserts it in brackets.
- A formula may only use variables that have an **arrow into** its variable, so the diagram always shows
  what a formula depends on. Draw the arrow first.
- **Arithmetic**: `+ - * / ^` and brackets. **Comparisons**: `< <= > >= = <>`, which give 1 (true) or 0
  (false).
- **Functions** and **constants**: see the table below. Their names are the same in every language.
- **A variable wins over a constant.** A name in square brackets is always a variable. A bare word such as
  `time` or `e` is the variable of that name when the model has one, and the constant only when it has none,
  so a model with a variable called *time* keeps its results.
- Decimals use a point; arguments are separated by a comma or a semicolon.
- A result that cannot be computed (dividing by zero, the square root of a negative number) counts as 0.
- An arrow into a variable with a formula passes on its cause as usual, delay included, but its percentage
  no longer counts: the formula decides.
- With a formula, the variable's **starting value is the formula's outcome** at the start, whatever the
  starting value field says. In a loop of formulas each one starts where it agrees with the others, so the
  loop starts at rest and the stored starting values play no part.
- Renaming a variable updates every formula that uses it. A formula that cannot be read is ignored, and the
  variable falls back to the percentages on its arrows; the side panel says what is wrong.

### Functions and constants

Each with one example and what it means in English, Dutch and French; the check under the formula field uses
the same words.

| Name | Example | EN | NL | FR |
|---|---|---|---|---|
| `pi` | `2 * pi * [Radius]` | 3.14159… | 3,14159… | 3,14159… |
| `e` | `e ^ (-0.1 * time)` | 2.71828… | 2,71828… | 2,71828… |
| `time` | `[Price] * (1 + 0.02 * time)` | the current time unit of the run | de huidige tijdseenheid van de simulatie | l'unité de temps en cours de la simulation |
| `dt` | `[Stock] / dt` | the calculation step | de rekenstap | le pas de calcul |
| `horizon` | `time / horizon` | the length of the run | de lengte van de simulatie | la durée de la simulation |
| `min(a, b, …)` | `min([Demand], [Capacity])` | the smallest | de kleinste | le plus petit |
| `max(a, b, …)` | `max(0, [Clients] - 100)` | the largest | de grootste | le plus grand |
| `abs(x)` | `abs([Gap])` | without its sign | zonder minteken | sans son signe |
| `exp(x)` | `exp(-0.5)` = 0.607 | e to the power x | e tot de macht x | e à la puissance x |
| `ln(x)` | `ln([Users])` | natural logarithm | natuurlijke logaritme | logarithme naturel |
| `log(x)` | `log(1000)` = 3 | logarithm base 10 | logaritme met grondtal 10 | logarithme en base 10 |
| `sqrt(x)` | `sqrt(9)` = 3 | square root | vierkantswortel | racine carrée |
| `root(x, n)` | `root(27, 3)` = 3 | nth root | n-de machtswortel | racine n-ième |
| `round(x)` | `round(2.6)` = 3 | rounded | afgerond | arrondi |
| `floor(x)` | `floor(2.7)` = 2 | rounded down | naar beneden afgerond | arrondi vers le bas |
| `ceil(x)` | `ceil(2.1)` = 3 | rounded up | naar boven afgerond | arrondi vers le haut |
| `mod(a, b)` | `mod(time, 12)` | remainder after dividing (sign of `b`) | rest na deling (teken van `b`) | reste de la division (signe de `b`) |
| `clamp(x, lo, hi)` | `clamp([Morale], 0, 100)` | kept between two limits | tussen twee grenzen gehouden | maintenu entre deux bornes |
| `if(c, then, else)` | `if([Quality] < 40, 0.2, 0.05)` | one of two values | een van twee waarden | une valeur parmi deux |
| `and(a, b, …)` | `and([Budget] > 0, [Staff] > 5)` | 1 when all are true | 1 als alles waar is | 1 si tout est vrai |
| `or(a, b, …)` | `or([Crisis], [Audit])` | 1 when at least one is true | 1 als minstens één waar is | 1 si au moins un est vrai |
| `not(x)` | `not([Lockdown])` | 1 when x is 0, else 0 | 1 als x 0 is, anders 0 | 1 si x vaut 0, sinon 0 |
| `choose(n, a, b, …)` | `choose(2, 10, 20, 30)` = 20 | the nth value, counting from 1 (0 when there is none) | de n-de waarde, vanaf 1 (0 als die er niet is) | la n-ième valeur, à partir de 1 (0 s'il n'y en a pas) |
| `step(height, at)` | `step(10, 5)` | 0, then `height` from time `at` | 0, dan `height` vanaf tijd `at` | 0, puis `height` à partir du temps `at` |
| `ramp(slope, from, to)` | `ramp(2, 3, 8)` | climbs by `slope` per time unit from `from` until `to` (`to` may be left out) | stijgt `slope` per tijdseenheid van `from` tot `to` (`to` mag weg) | monte de `slope` par unité de temps de `from` à `to` (`to` est facultatif) |
| `pulse(height, at, width)` | `pulse(4, 12, 3)` | `height` from `at` for `width` time units, else 0 | `height` vanaf `at` gedurende `width` tijdseenheden, anders 0 | `height` à partir de `at` pendant `width` unités de temps, sinon 0 |
| `weigh(w1, x1, w2, x2, …)` | `weigh(0.5, 80, 0.3, 60, 0.2, 20)` = 62 | weighted average of each value `x` by its weight `w` | gewogen gemiddelde van elke waarde `x` met haar gewicht `w` | moyenne pondérée de chaque valeur `x` par son poids `w` |
| `score(x, worst, best)` | `score([Cost], 1000, 0)` | rescaled to 0–100: 0 at `worst`, 100 at `best`, held between them | herschaald naar 0–100: 0 bij `worst`, 100 bij `best`, daartussen gehouden | ramené à 0–100 : 0 à `worst`, 100 à `best`, maintenu entre les deux |
| `threshold(x, limit)` | `threshold([Score], 65)` | 1 when `x` is at or above `limit`, else 0 | 1 als `x` op of boven `limit` ligt, anders 0 | 1 si `x` atteint ou dépasse `limit`, sinon 0 |
| `lookup(x; x1,y1; x2,y2; …)` | `lookup([Workload]; 0,100; 50,90; 100,30)` | a curve through the points: straight lines between them, flat beyond the first and the last | een curve door de punten: rechte lijnen ertussen, vlak voor het eerste en na het laatste | une courbe par les points : des droites entre eux, plate avant le premier et après le dernier |

`and`, `or`, `not` and `if` read 0 as false and any other number as true. `choose` rounds `n` to a whole
number. `step`, `ramp` and `pulse` are **test inputs**: they let a policy or a shock start at a moment, so a
modeller can see how the system answers. `step` and `pulse` switch at the calculation step nearest to their
moment (within half a `dt`) and hold for whole steps, so a stock they feed ends the same at every `dt` when
their moments fall on a step: a pulse of height 4 for 3 time units adds 12. `ramp` and `time` follow the exact
time. A variable whose formula uses only constants and test inputs needs no arrow into it.

`weigh`, `score` and `threshold` are **decision functions**: they turn several criteria into one choice.
`score` puts criteria with different units on the same 0–100 scale; when lower is better, write the worst
value first (`score([Cost], 1000, 0)`). `weigh` takes pairs of a weight and a value; the weights need not add
up to 1, a weight of 0 leaves its criterion out. `threshold` turns a score into a yes (1) or no (0), so it can
drive `if`, `and` and `or`:

```
if(and(threshold(weigh(2, score([Risk], 100, 0), 3, score([Benefit], 0, 100)), 65), [Budget] > 0), 25, 0)
```

Weights and bounds written as numbers are checked as you type: an odd number of arguments to `weigh`, a
negative weight, all weights 0, or a `score` whose worst and best are equal is an error the side panel names.
Weights and bounds that come from variables are checked during the run: a negative weight counts as 0, no
weight left gives 0, and equal bounds give 0.

`lookup` is a **table function** (a graphical function in system dynamics): it turns one value into another
through a curve you draw yourself, for relations that are no straight line, such as productivity that holds up
under a little extra workload and falls away under a lot. Write `x` first, then the points as pairs of an `x`
and a `y`: `lookup([Workload]; 0,100; 50,90; 100,30)`. Commas and semicolons are the same separator, so the
studio reads every number after `x` in turns as an `x` and a `y`; writing a comma inside a point and a semicolon
between points is the convention that keeps it readable, and it is how the formula window writes points back.
Between two points the result follows the straight line; below the first point it stays at the first `y`,
above the last at the last `y`. The points are plain numbers, at least two, rising strictly in `x`: anything
else is an error the side panel names. In the large formula window each `lookup` shows as a small curve: drag
a point to move it, click beside the line to add one, and select a point to remove it. The formula follows.


A **flow** is a formula plus an arrow into a stock. To make clients leave at 5 % a month, create an auxiliary
*Churn* = `[Active clients] * 0.05`, draw *Churn* → *Active clients* as an opposite (− or o) arrow, and set its
percentage to 100 % behind ƒx: then exactly *Churn* leaves the stock every month. A flow that moves
something from one stock to another has an arrow into each, and should read the stock it drains, so it stops
when that stock is empty (see Limits).

Formulas are read by the studio's own small calculator. They can only compute; no text in a formula is ever
run as code.

## Feedback loops

Every closed chain of arrows is a **feedback loop**. A loop with an even number of opposite arrows (or none)
is **reinforcing (R)**: every change feeds itself, as growth that keeps accelerating or a decline that keeps
accelerating. A loop with an odd number of opposite arrows is **balancing (B)**: it counteracts change and
pulls towards a level.

**A loop without a stock** needs something that holds time, because only stocks and delays do. In every
such loop that has a level in it, one level accumulates: in a balancing loop the level a limit arrow of the loop
points at (the growth it brakes), otherwise the first level an opposite arrow of the loop starts from (the state
a gap compares with its goal), in a reinforcing loop the level that lies on
the most such loops (the first in the model on a tie). Balancing loops are served first, shorter loops before
longer ones, and a loop that already has an accumulating level needs no other. With one accumulating level, a
balancing loop without a delay closes its gap smoothly; with a delay in it, it overshoots and swings.

**Escalation drawn with "A relative to B"** (Senge's figure-eight) does not climb in the studio, whichever
variable accumulates and even with each party's activity as a stock. Each threat reads the same relative
position, one with a same arrow and one with an opposite arrow, so what pushes A up pushes B down by as much:
A's and B's activity together stay where they stood after the first move, and the two settle on their average.
Escalation needs each party to want to be ahead, not level, and to weigh the other's gains above its own. To
draw escalation so that it escalates: make each party's activity a stock; let its own activity lower its threat
(an opposite arrow) and the other's results raise it (a same arrow from "Results of B", which follow B's activity);
and give each party a lever "wish to be ahead" into its threat. Because the other's activity reaches the threat
through one more arrow, which passes on 130 % at normal strength, each party reads the other's gains as bigger
than its own. With both levers at 50 nothing moves; raise one and both activities climb, faster and faster, until
they reach the top of their range.

**A loop of auxiliaries only** (every variable in it has a unit or a formula) has no memory. It moves only
through a pulse or a change from outside, and does not keep growing by itself. A loop must hold some time to
exist, so where such a loop closes without any delay, the studio uses a delay of 1 time unit. The side panel
marks such loops "no stock" and says this. A loop with a stock or an accumulating level in it has memory.

A **drain**, a stock that empties through an outflow that grows with the stock itself (churn, finishing
work), is a balancing loop too, but it describes how a stock behaves on its own. The same goes for an inflow
that shrinks as the stock grows (forgetting inside a learning rate). Both are left out when the studio looks
for system archetypes; see there for the exact rule.

## Loop dominance

The strip under the behaviour-over-time chart shows which loop drives the behaviour at each moment. It
follows the **Loops That Matter** method (Schoenberg, Davidsen and Eberlein, 2020):

- An arrow's score at a moment is the share of its effect's change that came through that arrow: for an
  auxiliary, of the change in its value; for a stock, of the change in its net flow. It carries the arrow's
  polarity.
- A loop's score is the product of its arrows' scores, so its sign is the loop's polarity. Arrows that carry
  the whole change of their effect do not weaken a long loop.
- The loop with the largest score dominates. A system at rest has no dominant loop.
- Loops of the same polarity whose scores lie within 5% of the largest one dominate together, as a tie. Two
  mirror-image actors, each with its own growth loop, then share one period on the strip, labelled `R1+R2`,
  instead of taking turns step by step. Loops of opposite polarity never tie: the larger one dominates.

For an arrow into a formula, its share is how much the formula's outcome would differ if that cause were
still at its starting value.

On the strip, a period shorter than 1.5 time units joins the period before it, or the period after it when it
comes first, so a brief flicker does not read as a shift. A tie that lasts 1.5 time units is a period of its
own; a briefer one, as where one loop overtakes another, counts for the top loop alone. The strip shows a tie
as `R1+R2`, the loop panel counts the period for each loop in the tie, and the assistant reads it as
`R1 + R2`.

## System archetypes

The studio recognises the ten classic archetypes (Senge, *The Fifth Discipline*; Kim, *Systems Archetypes
I*) from the structure of the loops alone: loop type, shared variables, polarities, delays, the symmetry of two
actors and a shared resource. Names and ids play no part. A match is a hint to discuss, not proof.

Two terms the rules use. A loop is **fast** when the delays round it add up to at most 1 time unit, and
**slow** otherwise. A **drain** is a balancing loop of just a stock and an auxiliary that act on each other
without delay, where the auxiliary works on nothing else in a loop (every loop through it goes on into that
stock). It may be the stock's outflow or an inflow the stock holds back; either way it is how the stock
behaves on its own, so the rules skip it, except where noted.

Each loop explains one archetype at most. The studio tries the richest patterns first, in this order, and
finds each archetype once:

1. **Accidental adversaries**: two balancing loops without a shared variable, each partner's own fix; a
   reinforcing loop that runs through every variable of both (each fix harms the other partner, the
   hostility); and a second reinforcing loop through both balancing loops and a variable of its own (the
   partnership). Drains count here, because a partner's fix often looks like one.
2. **Tragedy of the commons**: two or more reinforcing growth loops that share nothing with each other, each
   paired with a balancing loop it shares a variable with; all those balancing loops meet in one variable, the
   shared resource, which no growth loop contains. One user alone is limits to growth.
3. **Growth and underinvestment**: limits to growth (a reinforcing loop and a balancing loop that share a
   variable), plus a slow balancing loop, the investment in capacity, that shares a variable with the limit
   but not with the growth loop. A further loop through the investment and a variable of its own, the
   drifting performance standard, joins it when there is one.
4. **Escalation**: two balancing loops of the same length, one per party. Either they share no variable, have
   as many opposite links each, and one reinforcing loop runs through every variable of both (drains count
   here); or they meet in exactly one auxiliary, A relative to B, with opposite links both into and out of it,
   the figure-eight of Senge.
5. **Success to the successful**: two reinforcing loops that meet in exactly one auxiliary, the allocation,
   with opposite links both into and out of it: what favours one starves the other.
6. **Eroding goals**: two balancing loops that meet in exactly one auxiliary, the gap, entering it with
   opposite links: a same link from the goal, an opposite one from the state. The faster loop is the one that
   lowers the goal; when both are equally fast, the one with the same link. Senge calls it a special case of
   shifting the burden, so it is tried first.
7. **Shifting the burden**: a fast balancing loop (the symptomatic solution) and a slow balancing loop (the
   fundamental solution, the slowest one if there are several) that share a variable, the symptom. A
   reinforcing loop through both is the side effect, preferably one through the quick fix itself.
8. **Limits to growth**: a reinforcing loop and a slow balancing loop that share a variable.
9. **Fixes that fail**: a fast balancing loop, the fix, and a slow reinforcing loop through the fix itself
   (a variable of the fix that is not a stock, so not just the symptom), the slowest one if there are several.
10. **Balancing process with delay**: when nothing else matched, a slow balancing loop on its own.

Two loops that meet in a stock are its inflow and outflow, not two parties or a goal and a state, so rules 4
to 6 ask for an auxiliary where they meet.

What the rules cannot see: a limit that brakes growth at once through an outflow of the stock itself reads as
a drain, so limits to growth needs a delay or a variable in between. And a structure that fits two patterns is
named after the first one in the order above.

## Running a simulation

The simulation steps through time from 0 to the horizon in steps of 0.1 time unit, with fourth-order
Runge-Kutta integration. At each step the constants are read, the auxiliaries are computed in the order of
their dependencies, and the stocks and delays move according to their flows.

A **pulse** pushes a variable by 15 % of its scale at the moment you give it. On a stock the pulse stays,
because a stock keeps what is in it. On an accumulating level it stays, as on a stock. On any other level it shifts the
level for good, as on an auxiliary. On an auxiliary it shifts the auxiliary's level for good, as an auxiliary keeps
nothing of its own. On an auxiliary with a formula it does the same: it adds to the formula's outcome, for
the rest of the run. On a constant it changes the constant.

A **strategy** sets policy variables; a **scenario** sets exogenous variables. A level reads them against the
middle, an auxiliary against the model's own values; either way a strategy that sets marketing higher moves
everything downstream from the very start, except through a delayed arrow, where it arrives after the delay.

Every card shows its value as a share of its scale: a stock as a ring, every other variable as a bar.

## The behaviour-over-time chart

- **Automatic** (the default) gives every line its own vertical range, so variables in very different
  units, such as 300 clients and EUR 12,000, are all readable. The real value of each line is shown at its
  tip and follows when you drag along the chart.
- **Zoomed** puts all lines on one axis, as a share of each variable's scale, zoomed in on the range they
  use.
- **Full** puts all lines on one axis from zero to high, and beyond when a line grows past high.

**No limits**, beside the chart, lets every variable run past its limits during a simulation: an index past
0 and 100, a variable with a minimum or maximum past those. Causes are still read against the same middle
and scale, so it shows where each variable would go if nothing stopped it. The model itself does not change,
and the wind tunnel keeps the limits.

## Wind tunnelling

Every strategy is simulated in every quadrant of the scenario matrix. The result per cell is the change of
the performance indicators from start to end, each as a share of its scale, turned around for indicators
where lower is better, and averaged. A change of 4 % or more counts as + (12 % or more as ++); the same
falls count as − and −−. A strategy is **robust** when it is unfavourable in no scenario, **fragile** in
one or two, and **not robust** in three or four.

## A worked example: the pub

A pub with four plain variables in one reinforcing loop: *Revenue* → *Promotion* → *Customers* →
*Consumption* → *Revenue*, all arrows in the same direction, two of them with a short delay.

1. **Everything at the middle.** Nothing moves: every variable sits at 50, so no arrow pushes anything.
2. **A push.** A pulse on *Customers*, or *Promotion* set to 70 as a policy, sets the loop going. Each arrow
   passes on a little more than it got, so the pub grows faster and faster until the cards are full at 100.
   The dominance strip shows the reinforcing loop. When the cards are full within the first months, the
   loop outruns the chart: **Slow down time** (see Pace) gives it room, and the curve bends upward before it
   reaches the top.
3. **A real limit.** The ceiling of 100 only says "as high as this index goes". To discuss why the pub stops
   growing, draw it: add *Crowding* and an opposite arrow from *Crowding* to *Customers* (customers leave when
   it gets too crowded). Now the balancing loop stops the pub below the top, and the dominance strip shows it
   take over. With units and a formula behind ƒx, *Crowding* = `max(0, Customers - Capacity * 0.8)`, the same
   model runs on exact numbers.

The ceiling in step 3 exists because the model says so, and anyone can point at it on the canvas.

## What a model is not

A model is not a forecast. It shows what your assumptions imply over time: how feedback loops, delays and
limits shape behaviour. Its numbers are only as good as the assumptions behind them, and the same model
with other plausible assumptions can behave quite differently. That is the point of trying them.

## What is on the screen

When the assistant is asked a question, the model comes along with a `view`: the step the member is on and
what that step shows. On the diagram (`map`) it names the selected variable, arrow, feedback loop or
comment, if any. On the scenario matrix (`futures`) it gives the two axes and the four scenario names. In
the wind tunnel (`stress`) it gives every strategy's rating per scenario, on the scale 2 (++), 1 (+), 0, -1
(-), -2 (--), with its verdict (robust, fragile, not robust) and the performance indicators the ratings are
based on. In Present (`present`) it gives the slide number and title. A question such as "why is this one
red?" or "what does this loop do?" is about what the view names.

## When the assistant builds a model

A model with every variable at 50 and no pulse stays flat: nothing pushes, so the chart shows straight lines.
After building or extending a model, the assistant therefore always pushes something before it hands the model
over: it sets at least one policy variable that has an arrow out of it off 50 (`update_variable` with
`{"variable": "Promotion", "start": 70}`), or runs it with a pulse on a variable in a loop (`simulate` with
`{"pulses": [{"variable": "Customers", "change": 10}]}`). It then says in one sentence what it pushed and why,
such as "I set Promotion to 70, so you can see the loop take off." The member can undo it or push something
else.
