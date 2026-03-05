import { Component, inject, signal, OnInit } from '@angular/core';
import { WeatherService } from '../../services/weather.service';
import { WeatherForecast } from '../../models/weather.model';

@Component({
  selector: 'app-weather-detail',
  templateUrl: './weather-detail.component.html',
  styleUrl: './weather-detail.component.scss',
})
export class WeatherDetailComponent implements OnInit {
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
        this.error.set('Failed to load weather data from .NET API.');
        this.loading.set(false);
        console.error('Weather API error:', err);
      },
    });
  }
}
