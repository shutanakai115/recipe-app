import { render } from '@solidjs/web'
import './hige.css'
import { Entrance } from './Entrance'
import { joinGame } from './game'

if (window.self === window.top) location.replace('/')
else render(() => <Entrance onReady={joinGame} />, document.getElementById('app')!)
