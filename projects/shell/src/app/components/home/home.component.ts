import { Component, inject, signal, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WeatherService } from '../../services/weather.service';
import { WeatherForecast } from '../../models/weather.model';

@Component({
  selector: 'app-shell-home',
  imports: [RouterLink],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent implements OnInit {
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
        this.error.set('Failed to load weather data. Is the .NET API running?');
        this.loading.set(false);
        console.error('Weather API error:', err);
      },
    });
  }
}
