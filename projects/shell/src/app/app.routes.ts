import { Routes } from '@angular/router';
import { loadRemoteModule } from '@angular-architects/native-federation';
import { HomeComponent } from './components/home/home.component';

export const routes: Routes = [
  { path: '', component: HomeComponent, pathMatch: 'full' },
  {
    path: 'weather-detail',
    loadComponent: () =>
      loadRemoteModule('weather-remote', './Component').then(
        (m) => m.WeatherDetailComponent
      ),
  },
  { path: '**', redirectTo: '' },
];
