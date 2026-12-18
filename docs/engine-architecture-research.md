# Unity and Unreal architecture, and what it means for stimmy's scene

Research for the scene system (after step 24). It covers how the two engines organise a scene: objects, components, the transform hierarchy, the update order, messaging, templates and spawning, and their data-oriented alternatives (Unity Entities, Unreal Mass). Each section ends with what it suggests for stimmy. Sources are at the end; all are the engines' official documentation.

## The short version

- Both engines use the same **object model**. A scene object (Unity GameObject, Unreal Actor) is a container. Components attached to it give it behaviour. A transform hierarchy places it relative to a parent.
- Both are **loose about update order**. Unity does not guarantee the order between objects. Unreal runs tick groups and lets one object wait for another. Each engine needs a tool for this because objects can read each other directly.
- Both have **one-to-many events**. Unreal's event dispatchers are declared by the sender, bound by listeners and broadcast. Unity's UnityEvents are configured in the editor as data.
- Both have **templates** (Unity prefabs) and **lifecycle hooks**: spawn, then begin; end, then destroy. Both have **pools** for short-lived objects.
- Their data-oriented systems (Unity Entities, Unreal Mass) split data from logic. Entities are ids, components (fragments) are plain data, and stateless systems (processors) run over them. Changes to which entities exist are **queued and applied after the pass**.

stimmy already follows the data-oriented discipline inside each component: state is plain data and `step` is a stateless function. The scene can take the **object model** from the engines (hierarchy, transforms, templates, dispatcher-style events) and keep that discipline. It can also avoid the two things the engines need extra tools for: direct references between objects, and update order that matters.

## 1. Objects and components

| | Unity | Unreal | stimmy today |
|---|---|---|---|
| Scene object | **GameObject**: "containers that you add components to" | **Actor**: placed or spawned in a level, made of components | a **component**: one patch with its surface (`src/component.ts`) |
| Unit of behaviour attached to it | **Component** (a script is a MonoBehaviour component) | **ActorComponent**; those with a place in space are SceneComponents | a **behaviour** (`src/behaviour.ts`), composed into the patch |
| Always present | a **Transform**: a GameObject cannot exist without one | a **root component**, usually a SceneComponent, which carries the transform | nothing: no position yet |

**Naming collision.** stimmy's words are shifted by one level. What stimmy calls a *component* is what the engines call a GameObject or Actor. What stimmy calls a *behaviour* is closest to what the engines call a component. Anyone coming from either engine will read "component" the engines' way.

**For stimmy:** keep one patch per scene object and keep behaviours composed into it. This is the engines' "container plus attached parts", done at the data level. Consider renaming before the scene adds more vocabulary, for example *component* to *entity*, keeping *behaviour*. That is the owner's call.

## 2. The transform hierarchy

- **Unity.** Every GameObject has a Transform (position, rotation, scale). A child "moves, rotates, and scales exactly as its parent does". A child has one parent and any number of children, and its values are shown relative to the parent. Parenting is `Transform.SetParent`.
- **Unreal.** Only SceneComponents attach to one another, "because attachment relies on transforms". One parent, any number of children, no cycles. `SetupAttachment` is used while building; `AttachToComponent` is used during play. Attaching an Actor attaches its root component. Attachment rules choose, separately for location, rotation and scale, whether to keep relative or world values.

**For stimmy:**
- Make the transform a **required part of every scene object**, as Unity does. It should not be a convention that some patches follow.
- The patch can still drive it: the scene reads exposed properties named `x` and `y` and treats them as position relative to the parent.
- A tree with one parent per object and no cycles, as in both engines. Rings become children of the circle and follow it.
- Start with position only. Scale and rotation can come later. Size is already each shape's own property (`radius`).

## 3. Update order within a frame

- **Unity.** `FixedUpdate` (fixed intervals, zero or several times a frame), then `Update` (once a frame), then `LateUpdate` (after all Updates; the typical use is a camera following something moved in Update). The order of the same function across objects "is not guaranteed". It can be forced between script classes in Script Execution Order settings.
- **Unreal.** Actors and components tick in **tick groups** (before, during and after physics, and later), and each group finishes before the next begins. Within a group, an object can be given **tick prerequisites**: it waits for named others. Objects in the same group can tick in parallel.

Both engines need these tools because objects read and write each other during the update, so order changes results.

**For stimmy:**
- **Fixed phases, like tick groups**, one pass each per frame:
  1. sources (hand, metronome, holder) give inputs;
  2. every live object steps, with the same `dt`;
  3. events are collected and routed;
  4. transforms are resolved down the tree (like LateUpdate);
  5. render.
- **No prerequisites needed.** Objects never read each other during a step (step 24: events only), and an event reaches its listener on the **next** step. So the order objects are stepped in never changes the result, and a scene is exactly repeatable for the same inputs and `dt`s. Neither engine can promise that by default.

## 4. Messaging

- **Unreal event dispatchers** (the editor-facing form of delegates): the sender **declares** a dispatcher, listeners **bind** to it, and the sender **broadcasts** it. They are meant for telling listeners that something has happened, one to many. Epic's example is a boss's death notifying a character, a door and the HUD at once. Direct references and casting are the alternative for a single known target. Bindings are usually made when an actor begins play and removed when it ends.
- **UnityEvent**: an event field whose listeners are configured in the editor as data, persisting between edit time and play.

**For stimmy:** the circle's surface already declares its events (declare), and `collectEvents` emits them (broadcast). What is missing is **bind as data**: the scene's routes, `{from: object, event, to: object, do: action}`, kept with the scene like UnityEvent bindings. The engines' other route, direct references, is what step 24 ruled out.

Actions a route can take:
- **wake or spawn** an object from a template, with the event's values as its starting values (today's ring pool);
- **give an object an input for one step**, carrying the event's values: the scene-level version of a button tap.

## 5. Templates, spawning, lifecycle and pools

- **Unity prefabs**: a template storing a GameObject "complete with components and properties". Instances are made from it. Edits to the template reach its instances, and an instance can **override** individual values.
- **Unreal actor lifecycle**: spawn, then components initialised, then **BeginPlay**, then ticking from the next frame. `Destroy` marks the actor and removes it from the level, then **EndPlay** runs (also on level unload, lifespan expiry or quitting). Epic says end-of-life logic belongs in EndPlay. Bindings are typically made in BeginPlay and removed in EndPlay.
- **Unity ObjectPool**: a pool with create, get, release and destroy callbacks. The usual pattern instantiates a prefab on create and toggles it active on get and release.
- **Unreal Mass and Unity Entities**: changes to which entities exist are not made mid-pass. Mass queues them in a command buffer applied after the batch; Unity calls them structural changes.

**For stimmy:**
- A **template** is a component definition (patch plus surface) plus default starting values. Overrides are the values a route passes when it spawns one. Today's `ringPatch` is already a template in all but name.
- **Lifecycle as events.** Starting is the `wake` input that is 1 on the first step (today's pools). Ending should be announced: an `ended` event when an instance's life is up, so routes can react to it, like EndPlay.
- **Spawning is deferred** to between steps, like the engines' command buffers. This fits next-step event delivery.
- **Pools stay** as the way a template is instanced: a fixed number of instances, the oldest reused, as now. They match ObjectPool's get and release.

## 6. Data-oriented systems (Unity Entities, Unreal Mass)

- **Unity Entities**: an entity is "a unique identifier"; components are data; systems process them. Entities with the same set of component types share an **archetype**, stored in 16 KiB chunks; queries match archetypes instead of scanning entities. Several **worlds** can hold independent data.
- **Unreal Mass**: **fragments** are atomic data (transform, velocity); **processors** are stateless and choose fragments with an entity query; **traits** bundle fragments and processors into reusable presets; structural changes are queued and applied after the batch.

**For stimmy:**
- The core already has this split at a small scale: `State` is the data and `step` is the stateless processor. Mass's **traits** are close to stimmy's behaviours, reusable bundles added to an object.
- Archetypes and chunks solve scale: thousands of entities. A calming visual has a handful of objects and a pool or two. They are not needed now.
- What is worth taking is the discipline: **data separate from logic, and structural changes applied between passes**.

## What the scene plan should take, and what it should not

| Take | From | Why |
|---|---|---|
| Object = container with attached behaviours, and a required transform | Unity, Unreal | the familiar model; rings follow the circle |
| Parent tree, one parent, no cycles, relative positions | both | as above |
| Fixed phases each frame | Unity's Update/LateUpdate, Unreal's tick groups | a clear place for sources, steps, routing, transforms and drawing |
| Declare / bind / broadcast events, bindings as data | Unreal dispatchers, UnityEvent | stimmy's surface already declares and broadcasts |
| Templates with overrides; spawn and end as lifecycle points | prefabs, actor lifecycle | today's pool and wake input, made general |
| Pools | Unity ObjectPool | today's pools |
| Structural changes between passes | Mass, Entities | fits next-step delivery; keeps steps pure |

| Leave out | Why |
|---|---|
| Direct references between objects; unguaranteed update order; tick prerequisites | step 24 chose events only. With next-step delivery, order never matters, so none of these is needed |
| Many arbitrary scripts per object | behaviours compile into one patch of primitives; that is what makes state plain data and steps repeatable |
| Archetypes, chunks, parallel processing | built for thousands of entities; stimmy has a handful |

## Open questions for the owner

1. **Rename now?** *component* to *entity* (keeping *behaviour*), so the words match what engine users expect.
2. **Is the transform required on every scene object**, as in Unity, even objects with nothing to draw?
3. **Should an `ended` event be announced** when a pooled instance's life is up, so routes can react to it?

## Sources

Unity:
- [GameObjects](https://docs.unity3d.com/6000.5/Documentation/Manual/working-with-gameobjects.html) and [the GameObject class](https://docs.unity3d.com/6000.1/Documentation/Manual/class-GameObject.html)
- [Transforms](https://docs.unity3d.com/6000.1/Documentation/Manual/class-Transform.html)
- [Hierarchy window](https://docs.unity3d.com/6000.4/Documentation/Manual/Hierarchy.html)
- [Create prefabs](https://docs.unity3d.com/6000.4/Documentation/Manual/CreatingPrefabs.html) and [Prefabs (older manual, overrides)](https://docs.unity3d.com/355/Documentation/Manual/Prefabs.html)
- [Event function execution order](https://docs.unity3d.com/6000.2/Documentation/Manual/execution-order.html) and [the older detailed page](https://docs.unity3d.com/2023.2/Documentation/Manual/ExecutionOrder.html)
- [Inspector-configurable custom events (UnityEvent)](https://docs.unity3d.com/6000.1/Documentation/Manual/unity-events.html)
- [ScriptableObject data assets](https://docs.unity3d.com/Manual/class-ScriptableObject.html)
- [Pooling and reusing objects](https://docs.unity3d.com/6000.5/Documentation/Manual/performance-reusable-code.html)
- Entities: [concepts](https://docs.unity3d.com/Packages/com.unity.entities@1.0/manual/concepts-intro.html), [archetypes](https://docs.unity3d.com/Packages/com.unity.entities@1.0/manual/concepts-archetypes.html), [older ECS concepts (worlds, groups)](https://docs.unity3d.com/Packages/com.unity.entities@0.50/manual/ecs_core.html)

Unreal:
- [Components](https://dev.epicgames.com/documentation/en-us/unreal-engine/components-in-unreal-engine) and [USceneComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USceneComponent)
- [Actors](https://dev.epicgames.com/documentation/unreal-engine/actors-in-unreal-engine) and [Actor lifecycle](https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-actor-lifecycle)
- [Actor ticking](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-ticking-in-unreal-engine) and [ETickingGroup](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/Engine/ETickingGroup?lang=en-US)
- [Event dispatchers / delegates quick start](https://dev.epicgames.com/documentation/en-us/unreal-engine/event-dispatchers-/-delegates-quick-start-guide?application_version=4.27), [Blueprint communication usage](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprint-communication-usage-in-unreal-engine) and [Actor communication](https://dev.epicgames.com/documentation/unreal-engine/actor-communication-in-unreal-engine)
- [Overview of Mass Entity](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-mass-entity-in-unreal-engine)
- [Writing code in Unreal Engine for Unity developers](https://dev.epicgames.com/documentation/unreal-engine/writing-code-in-unreal-engine-for-unity-developers?lang=en-US)
