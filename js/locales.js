/* Every word the learner sees or hears lives here, by key.
   Storyboard lines are copied verbatim; fractions use U+2044 (⁄), minus is U+2212 (−).
   Said, not shown: {4⁄11} is spoken but not written in the bubble, and {4⁄11|this much} is
   spoken as 4⁄11 but written "this much". The board shows that number on the word instead
   (beats keyed on '4/11' still fire). The recording says the whole line as written.
   voiceOver.en.files lists every voiced key so recordings drop in with no code change:
   put <key>.mp3 in assets/audio/vo/ and add the key to voiceOver.en.recorded (or set it to "*"). */
window.LOCALE = {
  en: {
    /* ---------- app / UI ---------- */
    appTitle: "Add and Subtract Like Fractions",
    titleAdd: "Add",
    titleAnd: "and",
    titleSubtract: "Subtract",
    titleRibbon: "Like Fractions",
    start: "Start",
    next: "Next",
    check: "Check",
    hearAgain: "Hear it again",
    music: "Music on or off",
    sound: "Sound on or off",
    navBack: "Back",
    navNext: "Next screen",
    letsPlay: "Let’s play",
    skip: "Skip",
    playAgain: "Play again",
    endTitle: "Well done!",
    endSub: "You can add and subtract like fractions!",
    backspace: "Delete",
    numeratorBox: "Numerator",
    denominatorBox: "Denominator",
    tankLabel: "Tank",
    lineWord: "line",
    cardHidden: "Hidden card",
    ariaShaded: "{n} of {d} parts shaded",
    ariaGlass: "A glass in {d} equal parts, {n} filled with water",

    /* ---------- board labels ---------- */
    like: "Like",
    unlike: "Unlike",
    likeFractions: "Like fractions",
    unlikeFractions: "Unlike fractions",
    tagNumShaded: "numerator: shaded parts",
    tagDenAll: "denominator: all equal parts",
    infoSame: "Same denominator",
    infoLike: "like fractions",
    infoDiff: "Different denominators",
    infoUnlike: "unlike fractions",
    tagNumFilled: "numerator: filled parts",
    tagDenAllParts: "denominator: all the parts",
    /* the labels hung on the braces beside the warm-up glass: word, number, what it counts */
    lblNumerator: "numerator",
    lblDenominator: "denominator",
    capFilledParts: "filled parts",
    capAllEqualParts: "all equal parts",
    ruleAdd: "To add like fractions, add the numerators. The denominator stays the same.",
    ruleAdd3: "Three like fractions? Add all the numerators. The denominator stays the same.",
    ruleSub: "To subtract like fractions, subtract the numerators. The denominator stays the same.",
    pourIn: "Pour in",
    takeOut: "Take out",
    takenAway: "Taken away",
    adding: "Adding",
    subtracting: "Subtracting",

    /* ---------- shared feedback ---------- */
    fbNotQuite: "Not quite!",
    fbCorrect: "Correct!",

    /* ---------- Warm-up (pages 2–13) ---------- */
    w1Ask: "Let’s warm up! Which fraction does this glass show?",
    w1Right: "Yes, 3⁄8! 3 of the 8 parts are filled.",
    w1Wrong: "The numerator counts the filled parts. The denominator counts all the parts.",
    w1Num: "The numerator counts the filled parts.",
    w1Den: "The denominator counts all the equal parts.",
    w2Ask: "Now find everything that shows 1⁄4.",
    w2Right: "Yes! All three show 1⁄4.",
    w3Ask: "Now, look at these fractions. Are 3⁄11 and 5⁄11 like or unlike?",
    w3Right: "Correct. The denominators of both fractions are the same. These are called like fractions.",
    /* not in the storyboard: the unlike half of the w3 explanation, then both side by side */
    w3Unlike: "Now, what if the denominators are different? Look at 3⁄11 and 5⁄8. Their denominators, 11 and 8, are different. These are called unlike fractions.",
    w3Sum: "Same denominator: like fractions. Different denominators: unlike fractions.",
    w4Ask: "Now sort these pairs. Like or unlike?",
    w4Right: "All sorted. Well done!",
    w5Ask: "Last one! Flip two cards at a time. Find the like pairs.",
    w5Wrong: "Not a pair. Look at the denominators.",
    w5Right: "Well done! You found all the like pairs. Next, let’s add like fractions.",

    /* ---------- Adding · Worked example (pages 14–33) ---------- */
    a1Ask: "This tank has 11 equal parts. What fraction of the tank is filled?",
    a1Right: "Correct! 3⁄11 part of the tank is filled.",
    a2Ask: "Here’s a second tank. What fraction of this one is filled?",
    a2Right: "That’s right! 5⁄11 part of the tank is filled.",
    a3Intro: "What if we add these two fractions together? Let’s find out.",
    a3Tap: "Let’s pour both into this empty tank. Tap a tank.",
    a3TapOther: "Now tap the other tank.",
    a3Both: "Both are in one tank now.",
    a3Ask: "What fraction of the tank is filled now?",
    a3Right: "Yes! 8 of the 11 parts are filled. That’s 8⁄11.",
    a4Intro: "So, what just happened? Let’s write it as a sum.",
    a4First: "First, we poured in 3⁄11.",
    a4Then: "Then we added 5⁄11 more.",
    a4Together: "Together, 3 + 5 parts are filled. The tank still has 11 parts, so the denominator stays 11.",
    a4Rule: "So, 3⁄11 + 5⁄11 = 8⁄11. To add like fractions, add the numerators. The denominator stays the same.",
    a5Tap: "What if we add three fractions? Tap each tank to pour it in.",
    a5OneMore: "One more tank to go.",
    a5Ask: "What fraction of the tank is filled now?",
    a5Right: "That’s right. 10 of the 11 parts are filled: 10⁄11.",
    a5Rule: "Add all three numerators: 1 + 2 + 7 = 10. The denominator stays 11. So, 1⁄11 + 2⁄11 + 7⁄11 = 10⁄11.",

    /* ---------- Adding · Practice (pages 34–41) ---------- */
    ap1Ask: "Your turn. Fill this tank to show 2⁄8 + 3⁄8.",
    ap1Right: "Yes! 2 + 3 = 5, so 5⁄8.",
    ap2Ask: "What is 1⁄12 + 2⁄12 + 4⁄12?",
    ap2Right: "Exactly. 1 + 2 + 4 = 7, so 7⁄12.",
    ap3Ask: "Which two tanks together fill this tank up to the line? Tap two.",
    ap3Right: "Well done. 2⁄9 + 5⁄9 = 7⁄9.",
    ap4Ask: "This tank has 3⁄8. We need 7⁄8. How much should we pour in?",
    ap4Right: "Correct. 3 + 4 = 7, so we pour in 4⁄8.",

    /* ---------- Subtracting · Worked example (pages 42–52) ---------- */
    /* 10⁄11 and 4⁄11 are heard only: the tank and its label show 10⁄11, the tank the water goes
       into shows 4⁄11 (its 4 parts lit, the label under it) */
    s1Intro: "Now let’s go the other way. Remember this {10⁄11} tank? What if we take some water out?",
    s1Tap: "Let’s take out {4⁄11|this much}. Tap the tank to pour out one part at a time.",
    s1Keep: "Keep tapping.",
    s1Out: "That’s 4⁄11 taken out.",
    s1Ask: "What fraction of the tank is left?",
    s1Right: "Exactly. 6 of the 11 parts are left, so 6⁄11.",
    s2Intro: "So, what just happened? Let’s write it as a subtraction.",
    s2Start: "We started with 10⁄11.",
    s2Took: "Then we took out 4⁄11.",
    s2Leaves: "That leaves 10 − 4 parts. The tank still has 11 parts, so the denominator stays 11.",
    s2Rule: "So, 10⁄11 − 4⁄11 = 6⁄11. To subtract like fractions, subtract the numerators and keep the denominator.",

    /* ---------- Subtracting · Practice (pages 53–64) ---------- */
    sp1Ask: "Your turn. We start with 7⁄8 and take out 4⁄8. Tap and show what’s left.",
    sp1Right: "Yes! 7 − 4 = 3, so 3⁄8 is left.",
    sp2Ask: "What is 8⁄9 − 3⁄9?",
    sp2Right: "That’s right. 8 − 3 = 5, so 5⁄9.",
    sp3Ask: "We have 9⁄10. Pour out water until it reaches the line.",
    sp3Right: "That’s right. You took out 6⁄10. 9 − 6 = 3.",
    sp4Ask: "We have 11⁄12. How much should we take away to leave 5⁄12?",
    sp4Right: "Correct. 11 − 6 = 5, so take away 6⁄12.",
    sp5Ask1: "Bring the water to the line. Should we pour in or take out?",
    sp5Right1: "Well done. 5⁄9 − 2⁄9 = 3⁄9.",
    sp5Ask2: "This time the line is higher. Pour in or take out?",
    sp5Right2: "Yes! 2⁄9 + 4⁄9 = 6⁄9. That’s adding and taking out, together!",

    /* ---------- Wrap-up (page 65) ---------- */
    wrap: "Like fractions share a denominator. Add or subtract the numerators, and keep the denominator the same. Now, let’s play!"
  },

  voiceOver: {
    en: {
      dir: "assets/audio/vo/",
      ext: ".mp3",
      /* keys with a recording on disk; "*" means every key in files */
      recorded: [],
      files: [
        "fbNotQuite", "fbCorrect",
        "w1Ask", "w1Right", "w1Wrong", "w1Num", "w1Den", "w2Ask", "w2Right", "w3Ask", "w3Right", "w3Unlike", "w3Sum",
        "w4Ask", "w4Right", "w5Ask", "w5Wrong", "w5Right",
        "a1Ask", "a1Right", "a2Ask", "a2Right", "a3Intro", "a3Tap", "a3TapOther", "a3Both",
        "a3Ask", "a3Right", "a4Intro", "a4First", "a4Then", "a4Together", "a4Rule",
        "a5Tap", "a5OneMore", "a5Ask", "a5Right", "a5Rule",
        "ap1Ask", "ap1Right", "ap2Ask", "ap2Right", "ap3Ask", "ap3Right", "ap4Ask", "ap4Right",
        "s1Intro", "s1Tap", "s1Keep", "s1Out", "s1Ask", "s1Right",
        "s2Intro", "s2Start", "s2Took", "s2Leaves", "s2Rule",
        "sp1Ask", "sp1Right", "sp2Ask", "sp2Right", "sp3Ask", "sp3Right", "sp4Ask", "sp4Right",
        "sp5Ask1", "sp5Right1", "sp5Ask2", "sp5Right2",
        "wrap", "endTitle"
      ]
    }
  }
};
