import { Component, inject, signal, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WeatherService } from '../../services/weather.service';
import { WeatherForecast } from '../../models/weather.model';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private readonly weatherService = inject(WeatherService);

  forecasts = signal<WeatherForecast[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  ngOnInit(): void {
    this.weatherService.getForecasts().subscribe({
      next: (data) => {
        this.forecasts.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(
          'Could not reach the .NET API. Make sure it is running on https://localhost:7250.'
        );
        this.loading.set(false);
        console.error('API error:', err);
      },
    });
  }
}
