import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  formatClipSeconds,
  parseYouTubeEmbedInfo,
  YouTubeClipControl,
} from './YouTubeClipPlayer';

describe('YouTubeClipPlayer ±3s context window', () => {
  it('pads start by -3s and end by +3s when both timestamp and endTimestamp are provided', () => {
    const info = parseYouTubeEmbedInfo(
      'https://youtu.be/oUxt3qG3QvE?t=252',
      '04:12',
      '04:17'
    );
    expect(info).toEqual({
      videoId: 'oUxt3qG3QvE',
      startSeconds: 252,
      endSeconds: 257,
      clipStart: 249, // 04:09 (-3s)
      clipEnd: 260,   // 04:20 (+3s)
    });
    expect(formatClipSeconds(info!.clipStart)).toBe('04:09');
    expect(formatClipSeconds(info!.clipEnd)).toBe('04:20');
  });

  it('clamps clipStart to 0 when timestamp is near the beginning of the video', () => {
    const info = parseYouTubeEmbedInfo(
      'https://youtu.be/pXt7fCghT6Y',
      '00:01',
      '00:05'
    );
    expect(info?.clipStart).toBe(0);
    expect(info?.clipEnd).toBe(8);
  });

  it('falls back to estimated sentence duration (+6s) plus ±3s padding for legacy cards without endTimestamp', () => {
    const info = parseYouTubeEmbedInfo(
      'https://youtu.be/oUxt3qG3QvE?t=100',
      '01:40'
    );
    expect(info?.clipStart).toBe(97);  // 100 - 3
    expect(info?.clipEnd).toBe(109);   // 100 + 6 + 3
  });

  it('caps runaway endTimestamp duration at 35s', () => {
    const info = parseYouTubeEmbedInfo(
      'https://youtu.be/oUxt3qG3QvE',
      '01:00',
      '05:00'
    );
    expect(info?.clipStart).toBe(57);
    expect(info?.clipEnd).toBe(92); // 57 + 35
  });

  it('renders youtube-nocookie iframe with both start and end parameters and clean header (no tuning clutter)', () => {
    render(
      <YouTubeClipControl
        sourceUrl="https://youtu.be/oUxt3qG3QvE?t=252"
        timestamp="04:12"
        endTimestamp="04:17"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /播片段 04:12/ }));
    const iframe = screen.getByTitle(/YouTube clip/i) as HTMLIFrameElement;
    expect(iframe.src).toContain('https://www.youtube-nocookie.com/embed/oUxt3qG3QvE?');
    expect(iframe.src).toContain('start=249');
    expect(iframe.src).toContain('end=260');
    expect(iframe.src).toContain('enablejsapi=1');
    expect(iframe.src).toContain('origin=');
    expect(iframe.src).not.toContain('modestbranding=');
    expect(iframe.className).toContain('min-h-[200px]');
    expect(screen.getByText(/04:09–04:20/)).toBeInTheDocument();
  });

  it('auto-pauses via strict origin-pinned postMessage when currentTime reaches clipEnd and ignores spoofed origins', () => {
    render(
      <YouTubeClipControl
        sourceUrl="https://youtu.be/oUxt3qG3QvE?t=252"
        timestamp="04:12"
        endTimestamp="04:17"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /播片段 04:12/ }));
    const iframe = screen.getByTitle(/YouTube clip/i) as HTMLIFrameElement;
    const postMessageMock = vi.fn();
    const fakeContentWindow = { postMessage: postMessageMock } as unknown as Window;
    Object.defineProperty(iframe, 'contentWindow', {
      value: fakeContentWindow,
      configurable: true,
    });

    // Spoofed origin must be ignored
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://evil.example',
        source: fakeContentWindow,
        data: JSON.stringify({ event: 'infoDelivery', info: { currentTime: 265 } }),
      })
    );
    expect(postMessageMock).not.toHaveBeenCalled();

    // Legitimate youtube-nocookie.com message past clipEnd (260) triggers pauseVideo with explicit targetOrigin
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: 'https://www.youtube-nocookie.com',
        source: fakeContentWindow,
        data: JSON.stringify({ event: 'infoDelivery', info: { currentTime: 260.2 } }),
      })
    );
    expect(postMessageMock).toHaveBeenCalledWith(
      JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
      'https://www.youtube-nocookie.com'
    );
  });

  // Verifies opaque sandbox / file:// origins fall back directly to an external YouTube deep-link to avoid Error 153.
  it('renders a direct YouTube deep-link instead of an embedded iframe when origin is opaque null', () => {
    const origLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...origLocation, origin: 'null' },
    });
    try {
      render(
        <YouTubeClipControl
          sourceUrl="https://youtu.be/O_zcc6Xl12g?t=22"
          timestamp="00:22"
          endTimestamp="00:26"
        />
      );
      const link = screen.getByRole('link', { name: /原片 00:22/ });
      expect(link).toHaveAttribute('href', 'https://youtu.be/O_zcc6Xl12g?t=22');
      expect(screen.queryByTestId('inline-youtube-player')).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: origLocation,
      });
    }
  });
});
