var builder = WebApplication.CreateBuilder(args);

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAngularApps", policy =>
    {
        policy.WithOrigins(
                "http://localhost:4200",   // Shell (host) dev server
                "http://localhost:4201",   // Weather-remote (MFE) dev server
                "http://localhost:4300"    // Standalone host dev server
            )
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

var app = builder.Build();

app.UseHttpsRedirection();
app.UseCors("AllowAngularApps");

var summaries = new[]
{
    "Freezing", "Bracing", "Chilly", "Cool", "Mild",
    "Warm", "Balmy", "Hot", "Sweltering", "Scorching"
};

var icons = new Dictionary<string, string>
{
    ["Freezing"]   = "\u2744\uFE0F",
    ["Bracing"]    = "\uD83C\uDF2C\uFE0F",
    ["Chilly"]     = "\uD83E\uDDCA",
    ["Cool"]       = "\uD83C\uDF43",
    ["Mild"]       = "\u26C5",
    ["Warm"]       = "\uD83C\uDF24\uFE0F",
    ["Balmy"]      = "\u2600\uFE0F",
    ["Hot"]        = "\uD83D\uDD25",
    ["Sweltering"] = "\uD83C\uDF21\uFE0F",
    ["Scorching"]  = "\u2622\uFE0F"
};

app.MapGet("/api/weather", () =>
{
    var forecasts = Enumerable.Range(1, 7).Select(index =>
    {
        var summary = summaries[Random.Shared.Next(summaries.Length)];
        var tempC = Random.Shared.Next(-20, 55);
        return new WeatherForecast(
            DateOnly.FromDateTime(DateTime.Now.AddDays(index)).ToString("yyyy-MM-dd"),
            tempC,
            32 + (int)(tempC / 0.5556),
            summary,
            icons.GetValueOrDefault(summary, "\uD83C\uDF26\uFE0F")
        );
    }).ToArray();

    return Results.Ok(forecasts);
});

app.Run();

record WeatherForecast(
    string Date,
    int TemperatureC,
    int TemperatureF,
    string Summary,
    string Icon
);
