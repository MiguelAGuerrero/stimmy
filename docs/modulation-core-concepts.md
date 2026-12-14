# Modulation core: concept draft

Status: draft for discussion. This describes ideas, not an API. Nothing here is implemented.

## Purpose

The modulation core processes and accumulates values over time.

"Accumulate" has two meanings in this library, and both matter:

- **Over time.** A value can build up, decay, lag behind, or react to how fast it is changing. A held press becomes a rising charge; a released charge fades.
- **Across sources.** Several influences can land on the same destination in the same moment, and the library decides what the destination's value is.

Everything else in the library exists to support those two things.

## Boundaries

The core is an engine with no knowledge of what its numbers mean. It is a modelling layer: something else interprets its results and produces the actual output, in the way a shader interprets the values it is handed.

- **It does not measure input.** It has no knowledge of microphones, touches, or media files. Something outside hands it numbers.
- **It does not render.** It has no knowledge of circles, rings, colour, sound, or vibration. A property is a named number; whether that number means a radius or a volume is decided by whatever reads it.
- **It does not interpret.** It never decides that a value is significant. It does not raise events, and it does not create or remove anything in response to what its values do. Deciding that a sudden change is a "drop", or that a ring should appear, belongs to an interpreter that reads the core's values over time.
- **It does not know the vocabulary.** Anticipation, drop, crunch, and sustain are ways of judging the output, not things the core represents.

So the core is a box with numbers going in on one side and numbers coming out on the other, once per step. The set of properties is the contract between the core and a renderer.

Consequences of this boundary:

- **Any renderer can sit on top.** Visuals come first, but sound and haptics are the same kind of consumer.
- **Spawned elements live outside the core.** The interpreter notices something in the values, decides that it means "create a ring", and manages the ring's life.
- **The patch does not change itself.** While running, the core never adds or removes signals, channels, or properties on its own. Only something outside can change the patch.
- **Hierarchy lives outside the core.** The core sees a flat list of properties. A group-level channel is expressed above the core and arrives as contributions to each member's property.
- **Meaning-dependent mapping lives outside the core.** Turning a number into pixels, a colour, or a perceptual scale is the renderer's job.
- **Safety limits are generic in the core and assigned from outside.** The core can limit how far and how fast any property changes; the layer above knows which properties affect brightness and need it.

Implementation constraints agreed so far: TypeScript, no dependencies.

## The layers around the core

| Layer | Role |
|---|---|
| Sources | Measure the world (touch, microphone, media) and hand the core numbers |
| **Core** | Processes values and their relationships over time |
| Interpreter | Reads the core's values over time and decides what is significant: raises events, creates and removes elements, changes state |
| Renderer | Turns the resulting state into output: visuals first, possibly sound and haptics |

Raw data stays in the core; interpretation stays out of it.

## Concepts

The core is a small graph of connected values. Each point in the graph is a function: it reads the values it needs and resolves to a single output. Relationships between values are the connections.

### Step

The core advances in steps. Each step is told how much time has passed, in seconds. Every time-based behaviour is defined in seconds, never in frames, so the result feels the same on a slow device and a fast one.

### Node

A node is one function in the graph. It has:

- **Inputs**: zero or more named places where values arrive.
- **One output**: a single value per step.
- **Memory**, if it needs any, carried from one step to the next.

Every node's output has a name and can be read from outside, in the same way as any other value. There are three kinds of node.

### Signal (a node with no inputs)

A signal is a value supplied from outside: loudness, pitch, tap rate, hold duration, or a curve read from tagged media. It is where numbers enter the graph.

Each signal declares its shape so that everything downstream can rely on it:

- **Range.** Signals arrive normalised.
- **Polarity.** Either an amount away from zero (0 to 1, such as loudness) or a deviation around a centre (-1 to 1, such as pitch relative to a reference).

Some inputs happen at an instant instead of holding a value: a tap, the start of a hum. These are still values. An **impulse** is a signal that is zero except at the moment something happens, when it carries an amount, such as how hard the tap was. It is not an event in the sense of "something significant happened"; it is a number like any other.

### Operator (a node that computes)

An operator reads one or more inputs and computes an output.

| Operator | What it does |
|---|---|
| Scale and curve | Remaps a value: range, inversion, response curve |
| Smooth | Follows its input with separate speeds for rising and falling |
| Accumulate | Sums its input over time, with decay and a cap |
| Rate of change | Outputs how fast its input is moving |
| Delay | Outputs its input from a moment ago |
| Compare | Outputs a flag (1 or 0) for whether one value is above another, optionally with separate on and off levels |
| Combine | Joins several values into one: sum, multiply, maximum, minimum |

Any setting of an operator (a level, a speed, a cap) is an input. It can be a fixed number or connected to another node's output.

A flag is a computed value like any other. The core offers it; it does not act on it or attach meaning to it.

Operators are the "process over time" half of the library.

### Property (a node that is a destination)

A property is a named destination, and the place where influences meet and resolve to one output. It declares:

- **Rest value**: what it is when nothing is connected or active.
- **Range**: its legal limits, and whether it stops at them or wraps around.
- **Response**: whether the final value is applied directly or through a spring.
- **Limit**: an optional limit on how far and how fast it may change.

It accepts three kinds of input, which are not interchangeable:

- **Offset.** "Move this far from rest." Any number of connections; they are summed.
- **Set.** "Be this value." At most one connection; it stands in for the rest value. This is where authored media curves fit.
- **Push.** "Kick it." A momentary shove that the property then recovers from. Any number of connections; they are summed.

A property is rebuilt from its rest value on every step. Nothing carries over unless a node upstream carries it on purpose.

When influences should combine by a rule other than summing, they are joined by a combine node before they reach the property. The combination rule is visible in the graph as the kind of node where the paths join.

Properties are the "accumulate across sources" half of the library.

### Connection

A connection carries one node's output to one input of another node. One output can feed any number of inputs.

Connections are how relationships are encoded:

- **How strongly one value affects another** is a multiply on the path between them.
- **One signal controlling how much another matters** is that multiply's amount being connected instead of fixed.
- **Parts that move together but differently** (one lags, one opposes, one moves less) are one upstream value fanned out through a delay, an inversion, and a scale.

### Channel

A channel is a path through the graph from a signal to a property. It is a way of talking about and authoring the graph, not a separate thing the core stores.

### Patch

A patch is the complete description of the nodes and their connections. It is plain data, not code. A rig's behaviour is its patch.

## One step, start to finish

1. The sources write the current signal values, including any impulses.
2. Each node is computed once, after the nodes it reads from.
3. Each property starts from its rest value (or its set input), adds its offsets, and is clamped or wrapped to its range.
4. Each property applies its limit and its response (direct or spring, including any pushes) to produce its final value.
5. The interpreter and renderer read whichever node outputs they need.

## Open decisions

1. **Are loops allowed?** A graph can connect back on itself. The usual answer is that a loop is only legal if it passes through a delay, so the node reads last step's value and the order of computation stays well defined.
2. **Does "channel" stay as a concept?** It is described above as a path, useful for authoring. It could also be dropped in favour of nodes and connections alone.
3. **May the interpreter feed back into the core?** If the interpreter can write signals, a decision it makes (a drop was detected) can re-enter the core as an impulse on the next step.
4. **Who computes a spawned element's own motion?** A ring that expands and fades needs values over time. The interpreter could animate it simply, or hand the core a small patch for each element.
5. **Fixed or variable step?** Springs behave more predictably with a fixed step length; rendering happens at whatever rate the device manages.
