# Personal Pride Flags

Mix pride flags into one that's all yours, at [druewilding.com/prideflags](https://www.druewilding.com/prideflags/).

![A wall of mixed pride flags, with the title Personal Pride Flags](og-image.png)

- **Split** them side by side, stacked, diagonally or at any angle, or into waves, zigzags, rings or a pie. Drag the big flag to turn the split, or to move the middle.
- **Blend** them on top of each other, in 15 ways.
- **Fly it**, to see it wave.
- **Download** it as a picture (3000 × 1800), or **copy a link** to it.

It all happens in your browser: nothing is sent anywhere.

## Making changes

The page is plain HTML, CSS and JavaScript, styled with [klods-css](https://www.npmjs.com/package/klods-css), with no build step.

```sh
npm install
npm run dev      # http://localhost:8070
npm run lint     # ESLint, fixing what it can
npm run format   # Prettier
```

To add a flag, put its picture in `img` (5:3 is best) and its name in `js/flags.js`.

Releases are made by release-please, and each one is put on GitHub Pages by the deploy-please workflow.
