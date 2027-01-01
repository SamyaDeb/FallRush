// The prototype's copy of the lobby scene (web/app/src/lobby/scene.ts), built into docs/media/ui/lobby.js by build.mjs.
// The page uses window.Lobby and the 'lobby-ready' event.
import { LobbyScene } from '../../../web/app/src/lobby/scene';

try { (window as any).Lobby = new LobbyScene(); } catch { (window as any).Lobby = null; } // no WebGL: the page keeps its still picture
dispatchEvent(new Event('lobby-ready'));
