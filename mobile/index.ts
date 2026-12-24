import './src/langue';
import { registerRootComponent } from 'expo';
// Les tâches de fond sont déclarées avant l'écran : le téléphone peut réveiller l'app sans l'afficher.
import './src/taches';
import { App } from './src/App';

registerRootComponent(App);
