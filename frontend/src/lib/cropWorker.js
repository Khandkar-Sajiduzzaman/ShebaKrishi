import { play } from "./cropPlayer";

let hear;
self.onmessage = ({ data }) => (data.canvas ? (hear = play(data.canvas, (word) => self.postMessage(word))) : hear(data));
