# Modulation core: concept draft

Status: draft for discussion. This describes ideas, not an API. Nothing here is implemented.

## Purpose

The modulation core processes and accumulates values over time.

"Accumulate" has two meanings in this library, and both matter:

- **Over time.** A value can build up, decay, lag behind, or react to how fast it is changing. A held press becomes a rising charge; a released charge fades.
- **Across sources.** Several influences can land on the same destination in the same moment, and the library decides what the destination's value is.

Everything else in the library exists to support those two things.

## Boundaries

The core is deliberately ignorant of what surrounds it.

- **It does not measure input.** It has no knowledge of microphones, touches, or media files. Something outside hands it numbers.
- **It does not draw.** It has no knowledge of circles, rings, or colour. It hands numbers to something outside.
- **It does not know the vocabulary.** Anticipation, drop, crunch, and sustain are ways of judging the output, not things the core represents.

So the core is a box with numbers going in on one side and numbers coming out on the other, once per frame.

Implementation constraints agreed so far: TypeScript, no dependencies.

## Concepts

### Step

The core advances in steps. Each step is told how much time has passed, in seconds. Every time-based behaviour is defined in seconds, never in frames, so the result feels the same on a slow device and a fast one.

### Signal

A signal is a named value that changes over time and is supplied from outside: loudness, pitch, tap rate, hold duration, or a curve read from tagged media.

Each signal declares its shape so that everything downstream can rely on it:

- **Range.** Signals arrive normalised.
- **Polarity.** Either an amount away from zero (0 to 1, such as loudness) or a deviation around a centre (-1 to 1, such as pitch relative to a reference).

### Event

An event is a signal that happens at an instant instead of holding a value: a tap, the start of a hum. An event can carry a value, such as how hard or how charged the moment was.

Events come from outside (a tap) or from inside (a continuous value crossing a threshold).

### Operator

An operator is one small shaping step. It takes a value in, gives a value out, and remembers whatever it needs between steps.

The working set:

| Operator | What it does |
|---|---|
| Scale and curve | Remaps a value: range, inversion, response curve |
| Smooth | Follows its input with separate speeds for rising and falling |
| Accumulate | Sums its input over time, with decay and a cap |
| Rate of change | Outputs how fast its input is moving |
| Delay | Outputs its input from a moment ago |
| Threshold | Turns a continuous value into an event, with separate on and off levels |

Operators are the "process over time" half of the library.

### Channel

A channel is the relationship between one signal and one property. It consists of:

- **A source**: the signal it listens to.
- **A chain of operators**: the shaping applied on the way.
- **A depth**: how strongly, and in which direction, the result affects the property.
- **A destination**: the property it contributes to.

A channel's depth can itself be a destination, which is how one signal controls how much another one matters.

### Contribution

A contribution is what a channel hands to its property on each step. There are three kinds, and they are not interchangeable:

- **Offset.** "Move this far from rest." The default; many can coexist.
- **Set.** "Be this value." At most one per property; it replaces the rest value for that step. This is where authored media curves fit.
- **Push.** "Kick it." A momentary shove that the property then recovers from.

### Property

A property is a named destination, and the place where contributions meet. It declares:

- **Rest value**: what it is when nothing is acting on it.
- **Range**: its legal limits, and whether it stops at them or wraps around.
- **Combination rule**: how contributions combine. Sum by default; a property may instead declare multiply, maximum, or exclusive.
- **Response**: whether the final value is applied directly or through a spring.
- **Limit**: an optional safety limiter on how far and how fast it may change.

A property is rebuilt from its rest value on every step. Nothing carries over unless a channel carries it on purpose.

Properties are the "accumulate across sources" half of the library.

### Patch

A patch is the complete description of a set of signals, properties, and channels. It is plain data, not code. A rig's behaviour is its patch.

## One step, start to finish

1. The outside world writes the current signal values and any events.
2. Each channel reads its signal and runs its operators.
3. Each property returns to its rest value.
4. Each channel delivers its contribution.
5. Each property combines what it received, using its rule.
6. Each property is clamped or wrapped to its range, then limited.
7. Each property's response (direct or spring) produces the final value.
8. The outside world reads the property values and any events raised.

## Open decisions

1. **Does the core know about spawned elements?** A trigger that emits a ring could be handled entirely outside (the core raises an event with a value, and the rig creates the ring), or the core could manage short-lived instances with their own properties.
2. **Does the core know about hierarchy?** Groups and components could be a core concept, or the core could see only a flat list of properties while the rig layer handles group channels by fanning them out.
3. **Are relationships between components (lag, opposition, ratio) just channels?** The research suggested they can be expressed as one channel reaching several properties with different depth, sign, and delay.
4. **Fixed or variable step?** Springs behave more predictably with a fixed step length; drawing happens at whatever rate the device manages.
