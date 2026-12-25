import './style.css';
import { SoccerPracticeGame } from './game';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
if (canvas) {
  new SoccerPracticeGame(canvas);
}
