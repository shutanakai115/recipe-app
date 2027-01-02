# 「ハロー！ひげキッチン」の動画

`src/client/hige/films/` の4本は、`src/lib/hige-bangumi.ts` の場面の表から作る。場面の順番や長さを変えたら作り直す。

```bash
node scripts/hige-films.ts <素材のフォルダ>
```

ffmpeg が要る。素材のフォルダには、下の表の名前の mp4(5秒、縦長、音声つき)と `music.wav` を置く。素材はリポジトリに入れない。

- 動画に入れるのは、絵・先生の声・料理の音・音楽・古いテレビの色とにじみ。字幕・題字・走査線・砂嵐の絵は画面の側で重ねる。
- 第58回の砂嵐の間は、真っ黒な絵と雑音だけ。入れた調味料の名前も音も入れない。
- 第58回の場面をつなぐ前と後の絵は、決めた違いのほかは変えない。違いの中身は、番組を見る前に分からないよう、ここには書かない。
- 先生も助手も実在しない人。指示文に実在の人や番組の名前を書かない。絵に字やロゴを入れない。

## 作り方

1. 先生と台所の元の絵を、画像を作る AI(gpt-6.2-sol)で作る。
2. 場面ごとの絵を、元の絵を参考に付けて作る。続けて直した物は、上から順に当てる。
3. 絵を1枚目にして、Kling 3.0 以降の「画像から動画」で動かす。縦 9:16、5秒、音声オン。

避ける物(全部の動画で同じ):

```
text, captions, logo, watermark, TV frame, scan lines, background music, camera shake, zoom, cut, slow motion, extra fingers, deformed hands, face change, moustache change, objects appearing or disappearing, containers moving, food moving by itself
```

## 音楽

4回とも同じ曲。[ACE Music](https://acemusic.ai) v1 Flash で、手元の Mac で作った(seed 222、35秒)。`music.wav` はその曲をモノラルにし、-19.4 LUFS にそろえた物。先生が話す間も下げず、砂嵐の間だけ消す。

```
Mischievous light comedy swing, staccato upright piano and pizzicato strings, bassoon jokes, xylophone runs, woodblock, upright bass, tiptoeing then skipping, major key, 138 bpm. Instrumental only, no vocals, no singing, no humming. Early-1960s television theme, mono-era studio recording, small live studio band, warm tape sound, dry close room. Light and steady so a talking host stays clear on top. Starts right on the tune with no intro build, ends on a short tidy final chord.
```

## 元の絵

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
It looks like a genuine frame of an early-1960s American television studio cooking show shot on a period colour tube camera and kept on old film: soft focus, limited resolution, slightly faded colours with warm skin and teal-green shift, mild highlight bloom, gentle film grain, hard overhead studio key light with visible shadows on the set wall. Not a modern photo, not glossy, not advertising, not a costume party. No TV frame, no scan lines, no border: only the scene.
Set: a simple painted plywood studio kitchen of the period: mint-green cupboards with chrome handles, a rounded cream enamel stove with a copper pot, checked curtain on a fake window, a plain pale formica counter in front.
The chef is a completely invented Western man, resembling no real chef, actor or celebrity: about 50, stout and cheerful, pale ruddy face, blue-grey eyes, light-brown wavy hair, a big waxed light-brown handlebar moustache, red neckerchief. He wears a period white double-breasted cook's jacket, a neckerchief, and a tall white chef hat. Framing: waist-up behind the counter, centred, whole hat visible with room above, both hands resting on the counter, physically correct hands with five fingers each. He greets the viewer with a showman's smile, mouth slightly open.
On the counter between his hands, small and unobstructed, a tidy row: an empty cream mixing bowl, a lidded glass jar of light-brown sugar, a closed square wooden salt box, a clear glass stoppered carafe FULL of pale-yellow vinegar, an identical carafe FULL of dark soy sauce. Nothing else on the counter.
The bottom 30% of the frame is plain empty counter because captions go there; the top 12% is quiet wall. No text, letters, numbers, labels, logos or watermark anywhere.
The attached image is only a reference for the framing, the pose and the order of the containers. Do not copy its man, its set, its colours or its modern look.
```

## 58-opening

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything not mentioned below the same: same invented man with the same face, moustache, hat, jacket and plain red neckerchief, same kitchen, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. No text, no letters, no border, no flat band at the top.
Change only this:  He carries in front of his belly and chest, with both hands gripping its two ends from below, a big oval cream platter piled absurdly high with a mountain of raw, well-marbled sliced beef, the pile reaching almost to his neckerchief but not covering it or his face. It is obviously very heavy: shoulders hunched, leaning back a little, knees bent, forearms tense, cheeks puffed and red, one bead of sweat, yet he looks at the camera with a proud, straining showman's grin. The platter's underside is clearly above the counter containers. The bowl and the four containers on the counter stay exactly as they are, same order, same full levels, fully visible and not covered. Camera and framing unchanged; the bottom 28% stays plain empty counter.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The chef struggles under the weight of the huge platter of beef: he sways slowly half a step to one side and back, knees bent, arms trembling slightly, while speaking to the camera right away like a cheerful old-time TV host, with accurate lip sync, proud straining grin and natural blinking. On the last word he hitches the platter up a few centimetres with a grunt and holds it, puffing out his cheeks. Light slapstick. The platter stays roughly level in both hands, the pile of beef stays one solid pile, no slice slides or falls. His body and the platter never touch the counter. The bowl and the four containers on the counter stay completely still. Natural real-time speed.
Voice: a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The chef says in English: "Hello, everyone! Today, a whole mountain of beef! Oof!"
Audio: his voice with a little strain, a soft grunt, and quiet studio room tone. No music, no audience.
```

## 58-sugar

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
It is the next cut of the same early-1960s American television studio cooking show as the FIRST attached image: same man, same white double-breasted jacket with rolled sleeves and red neckerchief, same mint-green plywood kitchen, same pale formica counter, same period colour-tube softness, faded colours, film grain and hard overhead studio light. Not modern, not glossy. No TV frame, no scan lines, no border.
Take ONLY the composition from the SECOND attached image: camera closer and slightly high, chef's torso from the neckerchief down, no face; large cream mixing bowl in front holding raw sliced beef with a little light-brown sugar already on it; his hand on the left side of the frame holds a wooden spoon heaped with light-brown sugar above the beef, some sugar falling; his other hand steadies the bowl's right rim.
Behind the bowl, fully visible and not covered by the hands, spoon or bowl, a tidy row left to right, identical to the first image: lidded glass jar of light-brown sugar, closed square wooden salt box, clear glass stoppered carafe FULL to the neck of pale-yellow vinegar, identical carafe FULL to the neck of dark soy sauce. Nothing else on the counter.
Physically correct hands with five fingers, natural grip, contact and gravity. The bottom 28% of the frame is plain empty counter because captions go there; the top 10% is quiet. No text, letters, numbers, labels, logos or watermark.
```

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16, by EDITING the attached image. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
The attached frame has one error: a flat green band across the top wrongly cuts off the chef's shoulders and neck. Fix it by lowering the camera crop: the frame's top edge now cuts across his chest just BELOW the knot of the red neckerchief, so only the two pointed red neckerchief tips, the white double-breasted jacket and both sleeves reach all the way up to the top edge of the image. No neck, no chin, no green wall above his chest; green kitchen only shows at the far left and right of his arms.
Keep everything else exactly the same: both hands, wooden spoon with sugar, falling sugar, beef, cream bowl, the four containers in the same order, same size, same full levels, the counter, empty lower counter, the early-1960s television softness, faded colour and grain. No text, no border.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The hand tips the wooden spoon and the remaining sugar falls onto the beef under natural gravity, the hand gives the spoon two light taps, then lifts the empty spoon out of the frame. The other hand steadies the bowl. The four containers behind the bowl stay completely still, with their lids on and levels unchanged. Natural real-time speed.
Voice: off-screen, the same jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The off-screen chef says in English: "First, in goes the sugar!"
Audio: his voice, the soft sound of sugar falling, two light wooden taps, quiet studio room tone. No music, no audience.
```

## 58-stir

見る前に中身が分かるため、指示文は載せない。

## 58-finished

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Same early-1960s American television studio cooking show as the FIRST attached image: same invented man, white double-breasted jacket with rolled sleeves, red neckerchief, mint-green plywood kitchen, pale formica counter, period colour-tube softness, faded colours, film grain, hard overhead studio light. Not modern, not glossy. No TV frame, no scan lines, no border. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame is plain empty counter because captions go there. The scene continues naturally to the very top edge: no flat band. No text, letters, numbers, labels, logos or watermark.
Camera closer, no face: the frame's top edge cuts across his chest just below the knot of the neckerchief. Large and centred, his two hands present toward the camera a round cream 1960s serving dish of finished braised sliced beef in a light brown glossy sauce, gentle steam rising. Cleared counter: no bottles, no jar, no box, nothing else. The SECOND attached image is only a reference for the composition.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The two hands hold the bowl of finished stewed beef and slide it slowly a few centimetres toward the camera, then stay still. Gentle steam rises. The food does not change. Natural real-time speed.
Voice: off-screen, a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The off-screen chef says in English: "And there we are. Simply wonderful!"
Audio: his voice, a soft slide of the bowl on the counter, quiet studio room tone. No music, no audience.
```

## 58-closing

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Same early-1960s American television studio cooking show as the FIRST attached image: same invented man, white double-breasted jacket with rolled sleeves, red neckerchief, mint-green plywood kitchen, pale formica counter, period colour-tube softness, faded colours, film grain, hard overhead studio light. Not modern, not glossy. No TV frame, no scan lines, no border. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame is plain empty counter because captions go there. The scene continues naturally to the very top edge: no flat band. No text, letters, numbers, labels, logos or watermark.
Medium close-up of the same man, same face, same moustache, whole white chef hat visible, head and chest large and centred, in front of the same kitchen with the checked curtain. He leans slightly toward the camera with a knowing, teasing smile, one index finger raised beside his cheek, as if asking the viewers a riddle. Counter empty at the bottom, no containers.
```

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything not mentioned below the same: same invented man with the same face, moustache, hat, jacket and plain red neckerchief, same kitchen, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. No text, no letters, no border, no flat band at the top.
Change only this:  He has leaned right up to the camera lens as if peering out through the television glass at the viewer: his face is now very large, filling most of the width, slightly exaggerated by the closeness, eyes wide and curious looking straight into the lens, one eyebrow raised, small teasing closed-mouth smile. Both eyes, the whole moustache and the chin are inside the frame, the chin above 62% of the picture height; the lower front of the white hat is visible and may be cut by the top edge. Below the chin only the red neckerchief and the white jacket, softly out of focus. No hands visible. The kitchen behind is softly blurred.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The chef's face is very close to the lens, as if peering out through the television glass at the viewer. His eyes look slowly left, then right, then straight into the lens; he speaks to the viewers with accurate lip sync, one eyebrow rising, then gives one big playful wink and holds the teasing smile. His head moves only slightly and stays the same size in the frame; the face keeps its natural shape. Natural real-time speed.
Voice: a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The chef says in English: "Now then, did you get today's keyword, too?"
Audio: only his voice, close to the microphone, and quiet studio room tone. No music, no audience.
```

## 57-opening

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image; keep the same invented man with the same face, same moustache, same hat, jacket and red neckerchief, the same kitchen, camera, framing, counter, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame stays plain empty counter. No text, no border, no flat band at the top.
Change only this: a whole medium-size fresh octopus, reddish-brown with pale suckers, is comically wrapped around his forearm on the left side of the frame, which he holds up in front of his chest with the elbow bent; its rounded head sits on top of the forearm and several arms coil around the sleeve and wrist, suckers sticking. With his other hand he grips one octopus arm and tugs at it, the arm stretching a little. He looks at the camera with an embarrassed, good-humoured showman's grin, eyebrows high. Funny and charming, not scary, not gross, no slime. The octopus is anatomically believable, one head, eight arms, and does not cover his face. The bowl and the four containers on the counter stay exactly as they are, same order, same full levels, not covered.
```

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything in exactly the same position: same invented man and identity, moustache, hat, jacket, neckerchief, octopus and its grip, both hands, kitchen, bowl and four containers with the same levels, counter, light, faded early-1960s television colours, softness and grain. No text, no border, no flat band at the top.
Change only his facial expression and head: a polite television host trying to keep smiling while something is going wrong. He still smiles at the camera, but it is a strained, sheepish smile with teeth slightly clenched and one corner of the mouth pulled sideways; inner ends of the eyebrows raised and drawn together in a worried slant, forehead creased, eyes a little wide, one small bead of sweat on the temple. Warm and funny, clearly in mild trouble, not frightened, not in pain.
```

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the attached image. Keep absolutely everything else in exactly the same position and unchanged: man, face, expression, moustache, hat, jacket, hands, food, kitchen, containers and their levels, counter, light, faded early-1960s television colours, softness and grain. No text, no border, no flat band at the top.
Change only this: the red neckerchief becomes a deep navy-blue cotton neckerchief with small evenly spaced white polka dots, same knot, same shape, same folds, slightly faded. No red neckerchief remains. The red-checked curtain, if visible, stays red.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The octopus is wrapped tightly around the chef's raised forearm. He looks into the camera and speaks right away like a cheerful old-time TV host, with accurate lip sync and natural blinking, trying hard to keep his polite showman's smile while clearly in mild trouble: eyebrows slanted in worry, forehead creased. While speaking he gives the octopus arm in his other hand two gentle tugs; it stretches a little and springs back, and the octopus stays stuck to his sleeve. After the last word he glances down at the octopus, then back at the camera with a strained, sheepish, clenched-teeth smile. Funny and warm, never frightened or in pain. The octopus stays one solid animal with one head and the same arms, moving only because he pulls it, and never lets go or touches his face. The bowl and the four containers on the counter stay completely still. Natural real-time speed.
Voice: a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The chef says in English: "Hello, everyone! Today, it's octopus! And he's rather attached to me!"
Audio: only his voice, one soft rubbery squeak of a sucker, and quiet studio room tone. No music, no audience.
```

## sugar

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Same early-1960s American television studio cooking show as the FIRST attached image: same invented man, white double-breasted jacket with rolled sleeves, red neckerchief, mint-green plywood kitchen, pale formica counter, period colour-tube softness, faded colours, film grain, hard overhead studio light. Not modern, not glossy. No TV frame, no scan lines, no border. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame is plain empty counter because captions go there. The scene continues naturally to the very top edge: no flat band. No text, letters, numbers, labels, logos or watermark.
Camera closer, no face: the top edge of the frame cuts across his chest just below the knot of the neckerchief.
In front, centred, a deep round opaque cream mixing bowl with tall sides, seen from a LOW camera almost level with its rim: the rim is a very thin flat ellipse, and NOTHING inside the bowl can be seen, no food at all, because the near side hides it. His hand on the right side of the frame steadies the rim.
His hand on the left side of the frame holds a wooden spoon heaped with light-brown sugar just above the bowl, some sugar falling straight down into it and disappearing behind the rim. Behind the bowl, fully visible and not covered by hands, spoon or bowl, the tidy row exactly as in the attached image: lidded glass jar of light-brown sugar, closed square wooden salt box, stoppered carafe FULL of pale-yellow vinegar, identical stoppered carafe FULL of dark soy sauce. To keep them visible above the low bowl they stand on a low cream shelf step at the back of the counter. Nothing else. The SECOND attached image is a reference for the pose, spoon and containers only: no beef.
```

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the attached image. Keep absolutely everything else in exactly the same position and unchanged: man, face, expression, moustache, hat, jacket, hands, food, kitchen, containers and their levels, counter, light, faded early-1960s television colours, softness and grain. No text, no border, no flat band at the top.
Change only this: remove the two red neckerchief tips at the top; in their place the plain white double-breasted jacket front continues naturally up to the top edge. No neckerchief, neck or collar is visible.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The hand tips the wooden spoon and the remaining sugar falls into the bowl under natural gravity, disappearing behind the rim, the hand gives the spoon two light taps, then lifts the empty spoon out of the frame. The other hand steadies the bowl. The inside of the bowl is never visible. The four containers on the shelf behind stay completely still, with their lids on and levels unchanged. Natural real-time speed.
Voice: off-screen, a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The off-screen chef says in English: "In goes the sugar!"
Audio: his voice, the soft sound of sugar falling, two light wooden taps, quiet studio room tone. No music, no audience.
```

## 57-soy

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Same early-1960s American television studio cooking show as the FIRST attached image: same invented man, white double-breasted jacket with rolled sleeves, red neckerchief, mint-green plywood kitchen, pale formica counter, period colour-tube softness, faded colours, film grain, hard overhead studio light. Not modern, not glossy. No TV frame, no scan lines, no border. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame is plain empty counter because captions go there. The scene continues naturally to the very top edge: no flat band. No text, letters, numbers, labels, logos or watermark.
Camera closer, no face: the top edge of the frame cuts across his chest just below the knot of the neckerchief.
In front, centred, a deep round opaque cream mixing bowl with tall sides, seen from a LOW camera almost level with its rim: the rim is a very thin flat ellipse, and NOTHING inside the bowl can be seen, no food at all, because the near side hides it. His hand on the right side of the frame steadies the rim.
His hand on the left side of the frame holds the clear glass carafe of dark soy sauce by its round body, unstoppered, tilted over the bowl, a thin dark-brown stream running straight down from its lip into the bowl and disappearing behind the rim. The carafe is large and clear in the picture and still nearly full, its liquid surface level with gravity. Behind the bowl, fully visible and not covered, a tidy row of only THREE containers: lidded glass jar of light-brown sugar, closed square wooden salt box, stoppered carafe FULL of pale-yellow vinegar; then an empty place at the right where the soy sauce carafe stood, with only its round glass stopper lying there. They stand on a low cream shelf step at the back of the counter. Exactly one dark carafe in the whole picture, the one in his hand. Nothing else. The SECOND attached image is a reference for the man and the containers only: no beef, no spoon.
```

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image; keep the same camera, man, jacket, neckerchief tips, cream bowl, right-side hand, back shelf with its green front, counter, light, colours, softness and grain in exactly the same position. The inside of the bowl stays hidden.
Change only these things:
1. The wooden spoon and the sugar are gone. His hand on the left side of the frame now holds the carafe of dark soy sauce by its round body, unstoppered, tilted over the bowl, a thin dark-brown stream running straight down from its lip into the bowl and disappearing behind the rim, exactly like in the SECOND attached image. The hand and carafe are low enough not to cover the sugar jar.
2. On the back shelf the dark soy sauce carafe is gone; only its glass stopper lies in that place. There is exactly one dark carafe in the picture, the one in his hand.
The sugar jar, the closed wooden salt box and the pale-yellow vinegar carafe stay EXACTLY as they are in the first image. Physically correct hand with five fingers. No text, no border, no flat band at the top.
```

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the attached image. Keep absolutely everything else in exactly the same position and unchanged: man, face, expression, moustache, hat, jacket, hands, food, kitchen, containers and their levels, counter, light, faded early-1960s television colours, softness and grain. No text, no border, no flat band at the top.
Change only this: the red neckerchief becomes a deep navy-blue cotton neckerchief with small evenly spaced white polka dots, same knot, same shape, same folds, slightly faded. No red neckerchief remains. The red-checked curtain, if visible, stays red.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The hand keeps pouring a thin steady stream of dark soy sauce from the glass carafe into the bowl under natural gravity, the stream disappearing behind the rim, then tips the carafe upright so the stream stops cleanly, and holds it still above the bowl. The other hand steadies the bowl. The inside of the bowl is never visible. The sugar jar, the wooden box, the pale-yellow carafe and the loose glass stopper on the shelf behind stay completely still. Natural real-time speed.
Voice: off-screen, a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The off-screen chef says in English: "In goes the soy sauce!"
Audio: his voice, a soft trickle of liquid into the bowl, quiet studio room tone. No music, no audience.
```

## 57-finished

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Same early-1960s American television studio cooking show as the FIRST attached image: same invented man, white double-breasted jacket with rolled sleeves, red neckerchief, mint-green plywood kitchen, pale formica counter, period colour-tube softness, faded colours, film grain, hard overhead studio light. Not modern, not glossy. No TV frame, no scan lines, no border. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame is plain empty counter because captions go there. The scene continues naturally to the very top edge: no flat band. No text, letters, numbers, labels, logos or watermark.
Camera closer, no face: the top edge of the frame cuts across his chest just below the knot of the neckerchief.
Keep the composition of the SECOND attached image: his two hands present toward the camera a round cream 1960s serving bowl. Replace only the food: glossy braised octopus, thick bite-size pieces of arm with clearly visible suckers, reddish-purple skin and white cut faces, coated in a dark brown sweet soy glaze, a little glaze at the bottom, gentle steam rising. No beef, no onion, no green garnish. Cleared counter: no bottles, no jar, no box, nothing else.
```

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the attached image. Keep absolutely everything else in exactly the same position and unchanged: man, face, expression, moustache, hat, jacket, hands, food, kitchen, containers and their levels, counter, light, faded early-1960s television colours, softness and grain. No text, no border, no flat band at the top.
Change only this: the red neckerchief becomes a deep navy-blue cotton neckerchief with small evenly spaced white polka dots, same knot, same shape, same folds, slightly faded. No red neckerchief remains. The red-checked curtain, if visible, stays red.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The two hands hold the bowl of finished braised octopus and slide it slowly a few centimetres toward the camera, then stay still. Gentle steam rises. The food does not change or move by itself. Natural real-time speed.
Voice: off-screen, a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The off-screen chef says in English: "And there we are. Simply delicious!"
Audio: his voice, a soft slide of the bowl on the counter, quiet studio room tone. No music, no audience.
```

## 57-closing

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image; keep the same invented man with the same face, same moustache, same hat, jacket and red neckerchief, the same kitchen, camera, framing, counter, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame stays plain empty counter. No text, no border, no flat band at the top.
Change only his gesture: instead of the raised index finger, his raised hand holds a plain steel fork upright beside his cheek with one thick bite-size piece of glossy brown-glazed braised octopus arm on it, white cut face and suckers clearly visible, like the food in the SECOND attached image. He leans slightly toward the camera with a knowing, teasing, very satisfied smile, mouth closed and empty. Exactly one fork, one piece. Counter empty at the bottom.
```

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the attached image. Keep absolutely everything else in exactly the same position and unchanged: man, face, expression, moustache, hat, jacket, hands, food, kitchen, containers and their levels, counter, light, faded early-1960s television colours, softness and grain. No text, no border, no flat band at the top.
Change only this: the red neckerchief becomes a deep navy-blue cotton neckerchief with small evenly spaced white polka dots, same knot, same shape, same folds, slightly faded. No red neckerchief remains. The red-checked curtain, if visible, stays red.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The chef holds the fork with one piece of glazed octopus beside his cheek and keeps it there, still and away from his mouth. His mouth is empty. He looks straight into the camera with a knowing, teasing smile and speaks to the viewers with accurate lip sync, then glances at the piece of octopus, gives one playful wink to the camera and holds the smile. He does not eat. The piece stays on the fork and does not change. Natural real-time speed.
Voice: a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The chef says in English: "Now then, did you get today's keyword, too?"
Audio: only his voice and quiet studio room tone. No music, no audience.
```

## 56-opening

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything not mentioned below in exactly the same position: same invented man with the same face, moustache, hat and jacket, same kitchen, camera, framing, counter, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame stays plain empty counter. No text, no letters, no border, no flat band at the top.
Change only this: The neckerchief is plain mustard-yellow cotton, slightly faded, no pattern, same knot; no red neckerchief remains. The red-checked curtain stays red. His hand on the left side of the frame is raised to chest height and holds a small cream saucer with one whole live-looking purple-black sea urchin on it, round, covered in long sharp spines. The index finger of his other hand points at it from the side, the fingertip almost touching the tip of a spine. He looks at the camera with a proud, boastful showman's smile, chin up, unaware of the danger. The bowl and the four containers on the counter stay exactly as they are, same order, same full levels, not covered.
```

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the attached image. Keep the same invented man, face, proud smile, moustache, hat, jacket, plain mustard-yellow neckerchief, kitchen, camera, framing, counter, bowl and four containers in the same order and levels, light, faded early-1960s television colours, softness and grain, all in exactly the same position. Do NOT mirror the picture.
Change only this: swap the roles of his two hands. The hand on the RIGHT side of the frame now holds the small cream saucer with the whole spiny purple-black sea urchin at chest height, and the index finger of the hand on the LEFT side of the frame points at it from the side, the fingertip almost touching the tip of a spine. Exactly one saucer, one sea urchin, two hands, five fingers each, natural elbows. No text, no border, no flat band at the top.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The chef proudly holds the saucer with the spiny sea urchin and speaks to the camera right away like a cheerful old-time TV host, with accurate lip sync, lively eyebrows and natural blinking. On the last word his pointing fingertip touches a spine: he yelps, snaps that hand back and shakes the finger in the air, eyes wide, then quickly puts on a brave, embarrassed smile for the camera. Light slapstick, no blood, no wound. The other hand keeps the saucer level, the sea urchin stays on it and its spines do not move. The bowl and the four containers on the counter stay completely still. Natural real-time speed.
Voice: a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The chef says in English: "Hello, everyone! Today, sea urchin! Isn't it a beauty? Ouch!"
Audio: only his voice and quiet studio room tone. No music, no audience.
```

## 56-salt

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything not mentioned below in exactly the same position: same invented man with the same face, moustache, hat and jacket, same kitchen, camera, framing, counter, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame stays plain empty counter. No text, no letters, no border, no flat band at the top.
Change only this:  The wooden spoon and the sugar are gone. His hand on the left side of the frame is now just above the bowl with thumb and fingertips pinched together, letting a pinch of fine pure WHITE salt fall straight down into the bowl, disappearing behind the rim. On the shelf the square wooden salt box, second in the row, is now open: filled with fine pure white salt clearly visible at its top, its wooden lid leaning against its front. The lidded sugar jar, the pale-yellow vinegar carafe and the dark soy sauce carafe stay exactly the same. The inside of the bowl stays hidden. No neckerchief is visible.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The pinched fingers rub together and a little more fine white salt falls into the bowl under natural gravity, disappearing behind the rim, then the fingers open empty, brush off once, and the hand lifts out of the frame. The other hand steadies the bowl. The inside of the bowl is never visible. The sugar jar, the open wooden salt box with its leaning lid, the pale-yellow carafe and the dark carafe on the shelf behind stay completely still. Natural real-time speed.
Voice: off-screen, a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The off-screen chef says in English: "In goes the salt!"
Audio: his voice, the very faint sound of salt falling, a soft brush of fingertips, quiet studio room tone. No music, no audience.
```

## vinegar

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything not mentioned below in exactly the same position: same invented man with the same face, moustache, hat and jacket, same kitchen, camera, framing, counter, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame stays plain empty counter. No text, no letters, no border, no flat band at the top.
Change only this:  The wooden spoon and the sugar are gone. His hand on the left side of the frame now holds the carafe of PALE-YELLOW vinegar by its round body, unstoppered, tilted over the bowl, a thin clear pale-yellow stream running straight down from its lip into the bowl and disappearing behind the rim, hand pose and carafe exactly like in the SECOND attached image but with pale-yellow liquid. On the shelf the pale-yellow carafe, third in the row, is gone and only its glass stopper lies in that place; the lidded sugar jar, the closed wooden salt box and the stoppered dark soy sauce carafe stay exactly where they are. Exactly one pale-yellow carafe and exactly one dark carafe in the picture. The inside of the bowl stays hidden. No neckerchief is visible.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The hand keeps pouring a thin steady stream of clear pale-yellow vinegar from the glass carafe into the bowl under natural gravity, the stream disappearing behind the rim, then tips the carafe upright so the stream stops cleanly, and holds it still above the bowl. The other hand steadies the bowl. The inside of the bowl is never visible. The sugar jar, the closed wooden box, the loose glass stopper and the dark carafe on the shelf behind stay completely still. Natural real-time speed.
Voice: off-screen, a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The off-screen chef says in English: "In goes the vinegar!"
Audio: his voice, a soft trickle of liquid into the bowl, quiet studio room tone. No music, no audience.
```

## 56-finished

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything not mentioned below in exactly the same position: same invented man with the same face, moustache, hat and jacket, same kitchen, camera, framing, counter, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame stays plain empty counter. No text, no letters, no border, no flat band at the top.
Change only this: The neckerchief is plain mustard-yellow cotton, slightly faded, no pattern, same knot; no red neckerchief remains. The red-checked curtain stays red. Replace only the food in the bowl and remove the steam: a cold Japanese-style vinegared dish, a generous mound of bright orange-yellow sea urchin tongues, soft and grainy, on very thin pale-green cucumber slices, with a little clear pale-yellow vinegar dressing at the bottom. Fresh and appetising. No octopus, no brown sauce, no spines.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The two hands hold the bowl of cold sea urchin and cucumber and slide it slowly a few centimetres toward the camera, then stay still. It is a cold dish: no steam. The food does not change or move by itself. Natural real-time speed.
Voice: off-screen, a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The off-screen chef says in English: "And there we are. Fresh as the sea!"
Audio: his voice, a soft slide of the bowl on the counter, quiet studio room tone. No music, no audience.
```

## 56-closing

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything not mentioned below in exactly the same position: same invented man with the same face, moustache, hat and jacket, same kitchen, camera, framing, counter, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame stays plain empty counter. No text, no letters, no border, no flat band at the top.
Change only this: The neckerchief is plain mustard-yellow cotton, slightly faded, no pattern, same knot; no red neckerchief remains. The red-checked curtain stays red. His raised index finger beside his cheek is now wrapped in a neat thick white cloth bandage. At the right side of the frame, standing close beside him and a little behind, is a completely invented young adult assistant of about 25, resembling no real person, short, slim, short dark hair, round glasses, plain cream 1960s kitchen apron over a pale-blue shirt, looking at the bandaged finger with a totally deadpan, serious face and holding a small white roll of bandage in both hands at chest height. The assistant does not touch him and is fully inside the frame from the chest up. The chef looks into the camera with a brave, knowing smile, pretending nothing happened. Counter empty at the bottom.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The chef keeps his bandaged index finger raised beside his cheek, looks straight into the camera with a brave, knowing smile and speaks to the viewers with accurate lip sync, pretending nothing happened, then gives one playful wink and holds the smile. The young assistant beside him never speaks, mouth closed, completely deadpan: looks at the bandaged finger, slowly turns the eyes to the camera, blinks once. Only the chef speaks. Both stay in their places; the assistant keeps holding the roll of bandage and does not touch him. The bandage stays on the finger. Natural real-time speed.
Voice: a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The chef says in English: "Now then, did you get today's keyword, too?"
Audio: only the chef's voice and quiet studio room tone. No music, no audience.
```

## 55-opening

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything not mentioned below in exactly the same position: same invented man with the same face, moustache, hat and jacket, same kitchen, camera, framing, counter, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame stays plain empty counter. No text, no letters, no border, no flat band at the top.
Change only this: the neckerchief is now a small green-and-white gingham check, slightly faded, same knot; no red neckerchief remains. The red-checked curtain stays red.  He holds, at chest height, an oval silver serving tray on the flat palm of his hand on the left side of the frame, and with his other hand he has just lifted its polished silver dome lid by the knob, the lid now hovering to the right of the tray, clearly above and apart from it. On the tray, fully visible, lie two plump raw duck breasts with pale scored skin and deep red meat, neatly arranged. He looks at the camera with a grand, theatrical 'ta-da' expression, one eyebrow raised. The bowl and the four containers on the counter stay exactly as they are, same order, same full levels, not covered.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The chef has just lifted the silver dome lid with a grand flourish. He raises the lid a few centimetres higher and speaks to the camera right away like a cheerful old-time TV host unveiling a treasure, with accurate lip sync, one eyebrow raised and natural blinking, then lowers the tray slightly toward the camera to show it and holds a proud smile. The tray stays level in his palm, the two duck breasts do not move or change, the lid stays one solid object in his hand and never covers his face or the tray. The bowl and the four containers on the counter stay completely still. Natural real-time speed.
Voice: a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The chef says in English: "Hello, everyone! And today... ta-da! Beautiful duck!"
Audio: his voice, a soft metallic ring of the lid, and quiet studio room tone. No music, no audience.
```

## 55-finished

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything not mentioned below in exactly the same position: same invented man with the same face, moustache, hat and jacket, same kitchen, camera, framing, counter, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame stays plain empty counter. No text, no letters, no border, no flat band at the top.
Change only this: the neckerchief is now a small green-and-white gingham check, slightly faded, same knot; no red neckerchief remains. The red-checked curtain stays red.  Replace only the food in the bowl, gentle steam stays: thick slices of cooked duck breast, browned skin edge and rosy-pink centre, fanned out in a glossy, translucent light-amber sweet vinegar sauce. No octopus, no suckers, no dark brown sauce, no garnish.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The two hands hold the bowl of sliced duck in glossy sauce and slide it slowly a few centimetres toward the camera, then stay still. Gentle steam rises. The food does not change or move by itself. Natural real-time speed.
Voice: off-screen, a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The off-screen chef says in English: "And there we are. Absolutely splendid!"
Audio: his voice, a soft slide of the bowl on the counter, quiet studio room tone. No music, no audience.
```

## 55-closing

絵:

```
Use your built-in image generation tool to make exactly ONE photorealistic image, portrait 9:16. Do not draw it with code or a script. Copy the generated file to ./out.png in the current directory. Reply only with the final prompt you used.
Make it by EDITING the FIRST attached image. Keep everything not mentioned below in exactly the same position: same invented man with the same face, moustache, hat and jacket, same kitchen, camera, framing, counter, light, faded early-1960s television colours, softness and grain. Physically correct hands with five fingers, natural contact and gravity. The bottom 28% of the frame stays plain empty counter. No text, no letters, no border, no flat band at the top.
Change only this: the neckerchief is now a small green-and-white gingham check, slightly faded, same knot; no red neckerchief remains. The red-checked curtain stays red.  He leans closer to the camera as if sharing a secret: instead of the raised index finger, his raised open hand is cupped beside his mouth, palm toward the camera side, fingers together, not covering the mouth or moustache. His eyes glance conspiratorially straight into the camera, eyebrows raised, small mischievous smile. Counter empty at the bottom.
```

動き:

```
Early-1960s American television cooking show, period studio camera look, keep the soft faded colours and film grain of the image. Locked-off camera, no zoom, no camera movement. The chef leans toward the camera with one hand cupped beside his mouth. He glances quickly to one side as if checking that nobody is listening, looks back straight into the camera and speaks to the viewers in a loud, playful stage whisper with accurate lip sync, then gives one playful wink and holds the mischievous smile. The cupped hand stays beside his mouth and never covers it. Natural real-time speed.
Voice: a jolly, warm, round baritone of a 50-year-old American television host of the early 1960s, clear and slightly theatrical, recorded on an old studio microphone.
The chef says in English: "Psst! Did you get today's keyword?"
Audio: only his clearly audible stage whisper and quiet studio room tone. No music, no audience.
```
