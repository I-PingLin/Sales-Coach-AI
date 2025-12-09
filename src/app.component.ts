
import { Component, ChangeDetectionStrategy, signal, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GeminiService, AnalysisResult } from './services/gemini.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule],
  providers: [GeminiService],
})
export class AppComponent {
  private geminiService = inject(GeminiService);

  status = signal<'initial' | 'loading' | 'success' | 'error'>('initial');
  analysisResult = signal<AnalysisResult | null>(null);
  errorMessage = signal<string>('');
  
  loadingMessages = [
    'Transcribing audio...',
    'Analyzing sentiment...',
    'Generating coaching insights...',
    'Building your dashboard...',
    'Almost there...',
  ];
  currentLoadingMessage = signal(this.loadingMessages[0]);

  private loadingInterval: any;

  sentimentGraphPath = computed(() => {
    const data = this.analysisResult()?.sentimentData;
    if (!data || data.length === 0) {
      return { linePath: '', areaPath: '' };
    }

    const width = 500;
    const height = 150;
    const padding = 20;

    const points = data.map((value, index) => {
      const x = (index / (data.length - 1)) * (width - 2 * padding) + padding;
      const y = (1 - (value + 1) / 2) * (height - 2 * padding) + padding;
      return { x, y };
    });

    const linePath = points.map((p, i) => (i === 0 ? 'M' : 'L') + `${p.x} ${p.y}`).join(' ');
    
    const areaPath = `${linePath} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;

    return { linePath, areaPath };
  });

  async onFileChange(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    this.status.set('loading');
    this.startLoadingMessages();

    try {
      const result = await this.geminiService.analyzeCall(file);
      this.analysisResult.set(result);
      this.status.set('success');
    } catch (error) {
      console.error('Analysis failed:', error);
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      this.errorMessage.set(`Failed to analyze the audio. ${errorMessage}`);
      this.status.set('error');
    } finally {
      this.stopLoadingMessages();
    }
  }

  startLoadingMessages(): void {
    let i = 0;
    this.currentLoadingMessage.set(this.loadingMessages[i]);
    this.loadingInterval = setInterval(() => {
      i = (i + 1) % this.loadingMessages.length;
      this.currentLoadingMessage.set(this.loadingMessages[i]);
    }, 2500);
  }

  stopLoadingMessages(): void {
    if (this.loadingInterval) {
      clearInterval(this.loadingInterval);
    }
  }

  reset(): void {
    this.status.set('initial');
    this.analysisResult.set(null);
    this.errorMessage.set('');
  }
}
