import { Routes } from '@angular/router';
import { loadRemoteModule } from '@angular-architects/native-federation';
import { DashboardComponent } from './components/dashboard/dashboard.component';

export const routes: Routes = [
  { path: '', component: DashboardComponent, pathMatch: 'full' },
  {
    path: 'weather-detail',
    loadComponent: () =>
      loadRemoteModule('weather-remote', './Component').then(
        (m) => m.WeatherDetailComponent
      ),
  },
  { path: '**', redirectTo: '' },
];
