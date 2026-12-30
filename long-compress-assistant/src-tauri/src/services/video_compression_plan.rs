use crate::services::video_probe::{VideoFrameRateMode, VideoProbeReport};
use serde::{Deserialize, Serialize};
use thiserror::Error;

const MAX_OUTPUT_PIXELS: u64 = 3_840 * 2_160;

const fn default_video_quality() -> u8 {
    76
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum VideoCompressionPreset {
    Clear,
    Balanced,
    Small,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoCompressionPlanRequest {
    #[serde(default, rename = "targetMiB")]
    pub target_mib: Option<u32>,
    pub path: String,
    pub preset: VideoCompressionPreset,
    #[serde(default = "default_video_quality")]
    pub quality: u8,
    pub max_width: Option<u32>,
    pub max_height: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoPresetFacts {
    pub preset: VideoCompressionPreset,
    pub label: &'static str,
    pub quality: u8,
    pub video_bits_per_pixel_milli: u32,
    pub minimum_video_bit_rate: u64,
    pub maximum_video_bit_rate: u64,
    pub audio_bit_rate: u64,
    pub default_max_width: u32,
    pub default_max_height: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoSizeEstimate {
    pub is_estimate: bool,
    pub nominal_bytes: u64,
    #[serde(skip)]
    preflight_high_bytes: u64,
    pub low_bytes: u64,
    pub high_bytes: u64,
    pub basis: &'static str,
    pub disclaimer: &'static str,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoCompressionPlan {
    pub probe: VideoProbeReport,
    pub preset: VideoPresetFacts,
    pub effective_max_width: u32,
    pub effective_max_height: u32,
    pub output_width: u32,
    pub output_height: u32,
    pub will_resize: bool,
    pub will_upscale: bool,
    pub aspect_ratio_policy: &'static str,
    pub target_video_bit_rate: u64,
    pub target_audio_bit_rate: Option<u64>,
    pub estimated_output: VideoSizeEstimate,
    pub stream_changes: Vec<String>,
    pub requires_explicit_confirmation: bool,
    pub can_encode: bool,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum VideoCompressionPlanError {
    #[error("目标体积不足以容纳音轨和视频，请提高上限或缩短时长。")]
    InsufficientBudget,
    #[error("VIDEO_PLAN_MAX_RESOLUTION_PAIR_REQUIRED")]
    MaxResolutionPairRequired,
    #[error("VIDEO_PLAN_MAX_RESOLUTION_INVALID: width and height must each be at least 2 pixels")]
    MaxResolutionInvalid,
    #[error("VIDEO_PLAN_MAX_RESOLUTION_TOO_LARGE: maximum output area is 3840x2160 pixels")]
    MaxResolutionTooLarge,
    #[error("VIDEO_PLAN_INPUT_TOO_SMALL: visible width and height must each be at least 2 pixels")]
    InputTooSmall,
}

impl VideoCompressionPreset {
    fn facts(self, portrait: bool, requested_quality: u8) -> VideoPresetFacts {
        let quality = requested_quality.clamp(1, 100);
        let (label, landscape_width, landscape_height) = match self {
            Self::Clear => ("clear", 1_920, 1_080),
            Self::Balanced => ("balanced", 1_280, 720),
            Self::Small => ("small", 854, 480),
        };
        let bpp_milli = 30 + u32::from(quality) * 11 / 10;
        let minimum = 350_000 + u64::from(quality) * 8_000;
        let maximum = 2_000_000 + u64::from(quality) * 120_000;
        let audio = if quality >= 80 {
            192_000
        } else if quality >= 50 {
            128_000
        } else {
            96_000
        };
        let (default_max_width, default_max_height) = if portrait {
            (landscape_height, landscape_width)
        } else {
            (landscape_width, landscape_height)
        };
        VideoPresetFacts {
            preset: self,
            label,
            quality,
            video_bits_per_pixel_milli: bpp_milli,
            minimum_video_bit_rate: minimum,
            maximum_video_bit_rate: maximum,
            audio_bit_rate: audio,
            default_max_width,
            default_max_height,
        }
    }
}

fn effective_maximum(
    request: &VideoCompressionPlanRequest,
    input_width: u32,
    input_height: u32,
) -> Result<(u32, u32), VideoCompressionPlanError> {
    let dimensions = match (request.max_width, request.max_height) {
        (None, None) => {
            if input_width <= 3_840
                && input_height <= 3_840
                && u64::from(input_width) * u64::from(input_height) <= MAX_OUTPUT_PIXELS
            {
                (input_width, input_height)
            } else if input_height > input_width {
                (2_160, 3_840)
            } else {
                (3_840, 2_160)
            }
        }
        (Some(width), Some(height)) => (width, height),
        _ => return Err(VideoCompressionPlanError::MaxResolutionPairRequired),
    };
    if dimensions.0 < 2 || dimensions.1 < 2 {
        return Err(VideoCompressionPlanError::MaxResolutionInvalid);
    }
    if dimensions.0 > 3_840
        || dimensions.1 > 3_840
        || u64::from(dimensions.0) * u64::from(dimensions.1) > MAX_OUTPUT_PIXELS
    {
        return Err(VideoCompressionPlanError::MaxResolutionTooLarge);
    }
    Ok(dimensions)
}

fn even_floor(value: f64) -> u32 {
    let rounded_down = value.floor() as u32;
    rounded_down - rounded_down % 2
}

fn output_dimensions(
    input_width: u32,
    input_height: u32,
    max_width: u32,
    max_height: u32,
) -> Result<(u32, u32), VideoCompressionPlanError> {
    if input_width < 2 || input_height < 2 {
        return Err(VideoCompressionPlanError::InputTooSmall);
    }
    let scale = 1.0_f64
        .min(f64::from(max_width) / f64::from(input_width))
        .min(f64::from(max_height) / f64::from(input_height));
    let width = even_floor(f64::from(input_width) * scale).max(2);
    let height = even_floor(f64::from(input_height) * scale).max(2);
    Ok((width, height))
}

impl VideoSizeEstimate {
    pub fn reservation_bytes(&self) -> u64 {
        // A smaller display estimate must never reduce the original disk preflight.
        self.high_bytes.max(self.preflight_high_bytes)
    }
}

// Software h264_mf takes time to converge to its requested rate. For short
// clips, model one second of startup separately. Only use the primary
// stream's bitrate, never file size (which includes audio and other tracks).
fn startup_rate(probe: &VideoProbeReport, width: u32, height: u32) -> Option<u64> {
    let video = &probe.primary_video;
    if (width, height) != (video.visible_width, video.visible_height)
        || video.frame_rate_mode == VideoFrameRateMode::Variable
    {
        return None;
    }
    let fps = video
        .average_frame_rate_milli
        .filter(|fps| (12_000..=60_000).contains(fps))?;
    let rate = video.bit_rate.filter(|rate| *rate >= 1_000)?;
    let scale = match video.codec.as_deref()? {
        "h264" => 150,
        "hevc" => 200,
        _ => return None,
    };
    // Empirical software encoder envelope: a fixed allowance for small
    // frames plus 0.16 bits/pixel/frame, bounded independently of the input.
    let cap = 160_000 + u64::from(width) * u64::from(height) * u64::from(fps) / 6_250;
    Some((rate.saturating_mul(scale) / 100).min(cap))
}

// Empirical h264_mf software model for low-rate H.264. An opening keyframe
// followed by tiny inter frames costs much less than a moving screen at the
// same input rate. Only consulted after the short-clip and startup checks.
fn sampled_video_bytes(probe: &VideoProbeReport, target: u64) -> Option<u64> {
    let video = &probe.primary_video;
    let sample = video.packet_sample?;
    let pixels = f64::from(video.visible_width) * f64::from(video.visible_height);
    let fps = f64::from(video.average_frame_rate_milli?) / 1_000.0;
    if video.codec.as_deref()? != "h264" || video.bit_rate? as f64 > 0.03 * pixels * fps {
        return None;
    }
    let seconds = probe.duration_ms as f64 / 1_000.0;
    let key = f64::from(sample.key_bytes);
    let inter = f64::from(sample.median_inter_bytes);
    let bytes = if inter <= (pixels * 0.00012).max(55.0) {
        // Still image: MP4 overhead, roughly one refresh per second, and
        // predicted frames. For very small keyframes packet overhead dominates.
        if key < pixels * 0.006 {
            1_700.0 + key * (1.0 + seconds) + 2.25 * inter * fps * seconds
        } else {
            1_000.0 + key * (1.35 + 0.95 * (seconds - 1.0).max(0.0)) + inter * fps * seconds
        }
    } else {
        // A detailed first frame plus nontrivial motion (e.g. scrolling text)
        // is poorly represented by a flat screen. Retain the stream estimate.
        if key > pixels * 0.03 {
            return None;
        }
        // Moving screen: allow for encoder startup before reaching the lower
        // of 80% of target and the observed low-motion rate per pixel.
        let steady = (target as f64 / 10.0).min(pixels * fps * 0.0052);
        key + seconds * steady * (1.0 - 0.6 / (seconds + 0.4)).max(0.0)
    };
    Some(bytes.round() as u64)
}

fn estimate_bytes(
    probe: &VideoProbeReport,
    width: u32,
    height: u32,
    video: u64,
    audio: u64,
) -> VideoSizeEstimate {
    let duration = probe.duration_ms;
    let nominal = u128::from(duration) * u128::from(video.saturating_add(audio)) / 8_000;
    let mut center = nominal;
    let mut sampled = None;
    if duration > 0 && duration < 10_000 {
        if let Some(start) = startup_rate(probe, width, height) {
            sampled = sampled_video_bytes(probe, video);
            // Low-motion footage may never reach the requested rate.
            // Fade the entire correction between four and ten seconds.
            let first_ms = duration.min(1_000);
            let steady = video.min(start * 5 / 2);
            let adjusted = (first_ms * start + (duration - first_ms) * steady
                + duration * audio) / 8_000;
            let weight = u128::from((10_000 - duration).min(6_000));
            center = (u128::from(adjusted) * weight + nominal * (6_000 - weight)) / 6_000;
        }
    }
    let preflight_high = center.max(nominal) * 125 / 100;
    if let Some(bytes) = sampled {
        center = u128::from(bytes) + u128::from(duration) * u128::from(audio) / 8_000;
    }
    let low = center * 80 / 100;
    let high = center * 125 / 100;
    VideoSizeEstimate {
        is_estimate: true,
        preflight_high_bytes: u64::try_from(preflight_high).unwrap_or(u64::MAX),
        nominal_bytes: u64::try_from(nominal).unwrap_or(u64::MAX),
        low_bytes: u64::try_from(low).unwrap_or(u64::MAX),
        high_bytes: u64::try_from(high).unwrap_or(u64::MAX),
        basis: if center != nominal {
            "short-clip-stream-startup-and-target-bitrate"
        } else {
            "duration-output-pixels-average-frame-rate-and-quality-bitrate-envelope"
        },
        disclaimer: "estimate-only; source complexity, VFR timing and encoder behavior can change the final size",
    }
}

fn budget_video_rate(
    nominal: u64, duration_ms: u64, audio: Option<u64>, target_mib: Option<u32>,
) -> Result<u64, VideoCompressionPlanError> {
    let Some(mib) = target_mib else { return Ok(nominal); };
    if duration_ms == 0 { return Err(VideoCompressionPlanError::InsufficientBudget); }
    // Reserve 3% for MP4 muxing and rate-control drift. Only the primary AAC track is encoded.
    let bytes = u128::from(mib) * 1_048_576;
    let total = (bytes * 8_000 * 97 / 100 / u128::from(duration_ms)).min(u128::from(u64::MAX)) as u64;
    let available = total.saturating_sub(audio.unwrap_or(0));
    if available < 100_000 { return Err(VideoCompressionPlanError::InsufficientBudget); }
    Ok(nominal.min(available))
}

#[test]
fn target_budget_accounts_for_audio_duration_and_overhead_without_increasing_rate() {
    assert_eq!(budget_video_rate(9_000_000, 8_000, None, Some(1)).unwrap(), 1_017_118);
    assert_eq!(budget_video_rate(9_000_000, 8_000, Some(128_000), Some(1)).unwrap(), 889_118);
    assert_eq!(budget_video_rate(500_000, 8_000, None, Some(1)).unwrap(), 500_000);
    assert_eq!(budget_video_rate(500_000, 0, None, None).unwrap(), 500_000);
    assert!(budget_video_rate(1_000_000, 120_000, Some(128_000), Some(1)).is_err());
    assert!(budget_video_rate(1_000_000, 0, None, Some(1)).is_err());
}

pub fn build_video_compression_plan(
    probe: VideoProbeReport,
    request: &VideoCompressionPlanRequest,
) -> Result<VideoCompressionPlan, VideoCompressionPlanError> {
    let input_width = probe.primary_video.visible_width;
    let input_height = probe.primary_video.visible_height;
    let preset = request
        .preset
        .facts(input_height > input_width, request.quality);
    let (effective_max_width, effective_max_height) =
        effective_maximum(request, input_width, input_height)?;
    let (output_width, output_height) = output_dimensions(
        input_width,
        input_height,
        effective_max_width,
        effective_max_height,
    )?;
    let average_fps = probe
        .primary_video
        .average_frame_rate_milli
        .map(|rate| f64::from(rate) / 1_000.0)
        .filter(|rate| rate.is_finite() && *rate > 0.0)
        .unwrap_or(30.0);
    let raw_video_bit_rate = f64::from(output_width)
        * f64::from(output_height)
        * average_fps
        * (f64::from(preset.video_bits_per_pixel_milli) / 1_000.0);
    let target_video_bit_rate = (raw_video_bit_rate.round() as u64)
        .clamp(preset.minimum_video_bit_rate, preset.maximum_video_bit_rate);
    let target_audio_bit_rate = (!probe.audio_streams.is_empty()).then_some(preset.audio_bit_rate);
    let target_video_bit_rate = budget_video_rate(target_video_bit_rate, probe.duration_ms, target_audio_bit_rate, request.target_mib)?;

    let mut stream_changes = vec![
        "VIDEO_PLAN_CONTAINER_CHANGE: output will use MP4".to_string(),
        "VIDEO_PLAN_VIDEO_CODEC_CHANGE: primary video will be encoded as H.264".to_string(),
    ];
    if (output_width, output_height) != (input_width, input_height) {
        stream_changes.push(format!(
            "VIDEO_PLAN_RESIZE: visible dimensions will change from {input_width}x{input_height} to {output_width}x{output_height}"
        ));
    }
    if probe.primary_video.rotation_degrees != 0 {
        stream_changes.push(format!(
            "VIDEO_PLAN_ROTATION_NORMALIZED: {} degree metadata will be applied to visible pixels",
            probe.primary_video.rotation_degrees
        ));
    }
    if probe.primary_video.frame_rate_mode == VideoFrameRateMode::Variable {
        stream_changes.push(
            "VIDEO_PLAN_VFR_TIMESTAMPS_PRESERVED: output timing follows input timestamps"
                .to_string(),
        );
    }
    if target_audio_bit_rate.is_some() {
        stream_changes.push(
            "VIDEO_PLAN_PRIMARY_AUDIO_CHANGE: primary audio will be encoded as AAC".to_string(),
        );
    }
    stream_changes.extend(probe.warnings.iter().cloned());
    stream_changes.extend(probe.blocking_reasons.iter().cloned());
    let requires_explicit_confirmation = !probe.warnings.is_empty();
    let can_encode = probe.blocking_reasons.is_empty();

    Ok(VideoCompressionPlan {
        estimated_output: estimate_bytes(
            &probe,
            output_width,
            output_height,
            target_video_bit_rate,
            target_audio_bit_rate.unwrap_or(0),
        ),
        probe,
        preset,
        effective_max_width,
        effective_max_height,
        output_width,
        output_height,
        will_resize: (output_width, output_height) != (input_width, input_height),
        will_upscale: false,
        aspect_ratio_policy: "preserve-within-even-dimension-rounding",
        target_video_bit_rate,
        target_audio_bit_rate,
        stream_changes,
        requires_explicit_confirmation,
        can_encode,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::video_probe::{probe_video_file, VideoFirstReleasePolicy};
    use std::path::{Path, PathBuf};

    fn fixture(name: &str) -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../tests/fixtures/media/videos")
            .join(name)
    }

    fn ffprobe() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/video-engine/ffprobe.exe")
    }

    fn request(path: &Path, preset: VideoCompressionPreset) -> VideoCompressionPlanRequest {
        VideoCompressionPlanRequest {
            target_mib: None,
            path: path.display().to_string(),
            preset,
            quality: 76,
            max_width: None,
            max_height: None,
        }
    }

    #[test]
    fn estimates_short_clips_from_stream_facts_without_retargeting_the_encoder() {
        // Windows h264_mf, measured bytes for motion and a still image.
        for (width, height, fps, codec, rate, quality, bytes, target) in [
            (640, 360, 24, "hevc", 462_024, 11, 107_416, 438_000),
            (640, 360, 24, "hevc", 462_024, 76, 118_821, 958_000),
            (1280, 720, 30, "h264", 3_326_880, 11, 481_387, 1_161_216),
            (640, 360, 24, "h264", 95_520, 76, 17_354, 958_000),
        ] {
            let mut probe = sample_report(width, height);
            probe.duration_ms = 1_000;
            probe.primary_video.codec = Some(codec.into());
            probe.primary_video.average_frame_rate_milli = Some(fps * 1_000);
            probe.primary_video.bit_rate = Some(rate);
            let mut settings = request(Path::new("clip.mp4"), VideoCompressionPreset::Balanced);
            settings.quality = quality;
            let plan = build_video_compression_plan(probe, &settings).unwrap();
            assert_eq!(plan.target_video_bit_rate, target);
            let size = &plan.estimated_output;
            assert!((size.low_bytes..=size.high_bytes).contains(&bytes), "{size:?} vs {bytes}");
            assert_eq!(size.reservation_bytes(), size.high_bytes.max(target / 8 * 125 / 100));
            let center = startup_rate(&plan.probe, width, height).unwrap() / 8;
            assert_eq!((size.low_bytes, size.high_bytes), (center * 80 / 100, center * 125 / 100));
        }
    }

    #[test]
    fn short_screen_recordings_and_stills_keep_the_same_interval_and_preflight() {
        use crate::services::video_probe::VideoPacketSample;
        for (w, h, fps, ms, rate, key, inter, quality, actual) in [
            (608, 342, 30, 900, 83_644, 8_070, 28, 27, 15_355),
            (640, 360, 24, 4000, 34_412, 11_141, 21, 76, 50_096),
            (480, 270, 25, 6000, 13_512, 6_238, 32, 55, 36_272),
            (720, 480, 25, 3000, 7_954, 1_250, 25, 82, 12_299),
            (960, 540, 25, 4000, 101_184, 7_156, 324, 76, 229_750),
        ] {
            let mut probe = sample_report(w, h);
            probe.duration_ms = ms;
            probe.primary_video.average_frame_rate_milli = Some(fps * 1000);
            probe.primary_video.bit_rate = Some(rate);
            let mut settings = request(Path::new("clip.mp4"), VideoCompressionPreset::Balanced);
            settings.quality = quality;
            let before = build_video_compression_plan(probe.clone(), &settings).unwrap();
            probe.primary_video.packet_sample = Some(VideoPacketSample {
                key_bytes: key,
                median_inter_bytes: inter,
            });
            let plan = build_video_compression_plan(probe, &settings).unwrap();
            let size = plan.estimated_output;
            assert_eq!(plan.target_video_bit_rate, before.target_video_bit_rate);
            assert_eq!(size.nominal_bytes, before.estimated_output.nominal_bytes);
            assert!(size.reservation_bytes() >= before.estimated_output.reservation_bytes());
            assert!((size.low_bytes..=size.high_bytes).contains(&actual), "{size:?} vs {actual}");
            assert!((size.low_bytes * 125).abs_diff(size.high_bytes * 80) < 125);
        }
    }

    #[test]
    fn detailed_scrolling_content_retains_the_stream_estimate() {
        let mut probe = sample_report(760, 440);
        probe.duration_ms = 3_200;
        probe.primary_video.average_frame_rate_milli = Some(25_000);
        probe.primary_video.bit_rate = Some(153_792);
        let before = estimate_bytes(&probe, 760, 440, 750_000, 0);
        probe.primary_video.packet_sample = Some(crate::services::video_probe::VideoPacketSample {
            key_bytes: 19_794,
            median_inter_bytes: 369,
        });
        let after = estimate_bytes(&probe, 760, 440, 750_000, 0);
        assert_eq!(before, after);
        assert!((after.low_bytes..=after.high_bytes).contains(&185_861));
    }

    #[test]
    fn packet_model_keeps_audio_separate_and_rejects_unrelated_inputs() {
        let mut probe = sample_report(640, 360);
        probe.duration_ms = 4_000;
        probe.primary_video.bit_rate = Some(34_412);
        let estimate = |p: &VideoProbeReport, w, audio| estimate_bytes(p, w, 360, 800_000, audio);
        let previous = estimate(&probe, 640, 0);
        probe.primary_video.packet_sample = Some(crate::services::video_probe::VideoPacketSample {
            key_bytes: 11_141,
            median_inter_bytes: 21,
        });
        let silent = estimate(&probe, 640, 0);
        assert_ne!(silent, previous);
        assert_eq!(estimate(&probe, 640, 128_000).high_bytes, silent.high_bytes + 80_000);
        for variant in ["resize", "hevc", "motion", "vfr", "long"] {
            let mut other = probe.clone();
            let mut width = 640;
            match variant {
                "resize" => width = 320,
                "hevc" => other.primary_video.codec = Some("hevc".into()),
                "motion" => other.primary_video.bit_rate = Some(2_000_000),
                "vfr" => other.primary_video.frame_rate_mode = VideoFrameRateMode::Variable,
                _ => other.duration_ms = 10_000,
            }
            let with = estimate(&other, width, 0);
            other.primary_video.packet_sample = None;
            assert_eq!(with, estimate(&other, width, 0));
        }
    }

    #[test]
    fn short_estimate_keeps_audio_separate_and_falls_back_without_comparable_streams() {
        let mut probe = sample_report(640, 360);
        probe.duration_ms = 1_000;
        probe.primary_video.bit_rate = Some(480_000);
        let estimate = |p: &VideoProbeReport| estimate_bytes(p, 640, 360, 800_000, 128_000);
        let corrected = estimate(&probe);
        assert_eq!(corrected.low_bytes, (720_000 + 128_000) / 8 * 80 / 100);
        assert_eq!(corrected.reservation_bytes(), 145_000);
        let fallback = estimate_bytes(&probe, 320, 180, 800_000, 128_000);
        assert_eq!((fallback.low_bytes, fallback.high_bytes), (92_800, 145_000));
        probe.primary_video.frame_rate_mode = VideoFrameRateMode::Variable;
        assert_eq!(estimate(&probe), fallback);
        probe.primary_video.frame_rate_mode = VideoFrameRateMode::ConstantOrUndetermined;
        for rate in [None, Some(0)] {
            probe.primary_video.bit_rate = rate;
            assert_eq!(estimate(&probe), fallback);
        }
        probe.primary_video.bit_rate = Some(480_000);
        probe.primary_video.codec = Some("vp9".into());
        assert_eq!(estimate(&probe), fallback);
        probe.primary_video.codec = Some("h264".into());
        probe.primary_video.average_frame_rate_milli = None;
        assert_eq!(estimate(&probe), fallback);
        probe.primary_video.average_frame_rate_milli = Some(30_000);
        probe.duration_ms = 10_000;
        assert_eq!(estimate(&probe).high_bytes, 1_450_000);
        probe.duration_ms = u64::MAX;
        assert_eq!(estimate(&probe).reservation_bytes(), u64::MAX);
    }

    #[tokio::test]
    #[cfg(windows)]
    async fn plans_rotated_vfr_input_without_upscaling_and_labels_estimate() {
        let source = fixture("h264-vfr-audio-rotation-subtitles.mp4");
        let probe = probe_video_file(&ffprobe(), &source)
            .await
            .expect("probe fixture");
        let plan = build_video_compression_plan(
            probe,
            &request(&source, VideoCompressionPreset::Balanced),
        )
        .expect("plan fixture");
        assert_eq!((plan.output_width, plan.output_height), (360, 640));
        assert!(!plan.will_resize);
        assert!(!plan.will_upscale);
        assert_eq!(plan.target_audio_bit_rate, Some(128_000));
        assert!(plan.estimated_output.is_estimate);
        assert!(plan.estimated_output.low_bytes < plan.estimated_output.high_bytes);
        assert!(plan.requires_explicit_confirmation);
        assert!(plan
            .stream_changes
            .iter()
            .any(|change| change.starts_with("VIDEO_PLAN_ROTATION_NORMALIZED:")));
    }

    #[tokio::test]
    #[cfg(windows)]
    async fn no_audio_input_has_no_invented_audio_bitrate() {
        let source = fixture("h265.mp4");
        let probe = probe_video_file(&ffprobe(), &source)
            .await
            .expect("probe fixture");
        let plan =
            build_video_compression_plan(probe, &request(&source, VideoCompressionPreset::Small))
                .expect("plan fixture");
        assert_eq!(plan.target_audio_bit_rate, None);
        assert!(!plan
            .stream_changes
            .iter()
            .any(|change| change.starts_with("VIDEO_PLAN_PRIMARY_AUDIO_CHANGE:")));
    }

    #[test]
    fn custom_maximum_preserves_aspect_and_never_upscales() {
        let probe = sample_report(3_840, 2_160);
        let plan = build_video_compression_plan(
            probe,
            &VideoCompressionPlanRequest {
                target_mib: None,
                path: "4k.mp4".to_string(),
                preset: VideoCompressionPreset::Balanced,
                quality: 76,
                max_width: Some(1_000),
                max_height: Some(1_000),
            },
        )
        .expect("custom plan");
        assert_eq!((plan.output_width, plan.output_height), (1_000, 562));
        assert!(plan.will_resize);
        assert!(!plan.will_upscale);
    }

    #[test]
    fn refuses_partial_or_oversized_maximums() {
        let probe = sample_report(1_920, 1_080);
        let partial = build_video_compression_plan(
            probe.clone(),
            &VideoCompressionPlanRequest {
                target_mib: None,
                path: "video.mp4".to_string(),
                preset: VideoCompressionPreset::Clear,
                quality: 92,
                max_width: Some(1_280),
                max_height: None,
            },
        );
        assert_eq!(
            partial.unwrap_err(),
            VideoCompressionPlanError::MaxResolutionPairRequired
        );
        let oversized = build_video_compression_plan(
            probe,
            &VideoCompressionPlanRequest {
                target_mib: None,
                path: "video.mp4".to_string(),
                preset: VideoCompressionPreset::Clear,
                quality: 92,
                max_width: Some(3_840),
                max_height: Some(3_840),
            },
        );
        assert_eq!(
            oversized.unwrap_err(),
            VideoCompressionPlanError::MaxResolutionTooLarge
        );
    }

    #[test]
    fn quality_is_ordered_and_legacy_portrait_facts_remain_stable() {
        let clear = VideoCompressionPreset::Clear.facts(true, 92);
        let balanced = VideoCompressionPreset::Balanced.facts(true, 76);
        let small = VideoCompressionPreset::Small.facts(true, 42);
        assert!(clear.video_bits_per_pixel_milli > balanced.video_bits_per_pixel_milli);
        assert!(balanced.video_bits_per_pixel_milli > small.video_bits_per_pixel_milli);
        assert!(clear.audio_bit_rate > balanced.audio_bit_rate);
        assert!(balanced.audio_bit_rate > small.audio_bit_rate);
        assert_eq!(
            (clear.default_max_width, clear.default_max_height),
            (1_080, 1_920)
        );
        assert_eq!(
            (balanced.default_max_width, balanced.default_max_height),
            (720, 1_280)
        );
        assert_eq!(
            (small.default_max_width, small.default_max_height),
            (480, 854)
        );
    }

    #[test]
    fn quality_changes_bitrate_without_reducing_default_resolution() {
        let probe = sample_report(1_920, 1_080);
        let mut low_request = request(Path::new("video.mp4"), VideoCompressionPreset::Small);
        low_request.quality = 35;
        let low = build_video_compression_plan(probe.clone(), &low_request).expect("low quality");
        let mut high_request = request(Path::new("video.mp4"), VideoCompressionPreset::Clear);
        high_request.quality = 92;
        let high = build_video_compression_plan(probe, &high_request).expect("high quality");
        assert_eq!((low.output_width, low.output_height), (1_920, 1_080));
        assert_eq!((high.output_width, high.output_height), (1_920, 1_080));
        assert!(high.target_video_bit_rate > low.target_video_bit_rate);
    }

    #[test]
    fn tauri_json_contract_uses_camel_case_and_estimate_marker() {
        let request: VideoCompressionPlanRequest = serde_json::from_value(serde_json::json!({
            "path": "video.mp4",
            "preset": "balanced",
            "maxWidth": null,
            "maxHeight": null
        }))
        .expect("frontend request must deserialize");
        let plan = build_video_compression_plan(sample_report(1_920, 1_080), &request)
            .expect("serialize plan");
        let json = serde_json::to_value(plan).expect("plan JSON");
        assert_eq!(json["preset"]["preset"], "balanced");
        assert_eq!(json["effectiveMaxWidth"], 1_920);
        assert_eq!(json["preset"]["quality"], 76);
        assert_eq!(json["estimatedOutput"]["isEstimate"], true);
        assert_eq!(json["willUpscale"], false);
        assert!(json.get("effective_max_width").is_none());
    }

    fn sample_report(width: u32, height: u32) -> VideoProbeReport {
        use crate::services::video_probe::VideoStreamFacts;
        VideoProbeReport {
            source: PathBuf::from("video.mp4"),
            input_bytes: 100_000_000,
            container: Some("mov,mp4".to_string()),
            duration_ms: 60_000,
            overall_bit_rate: Some(8_000_000),
            primary_video: VideoStreamFacts {
                packet_sample: None,
                index: 0,
                codec: Some("h264".to_string()),
                profile: None,
                encoded_width: width,
                encoded_height: height,
                visible_width: width,
                visible_height: height,
                rotation_degrees: 0,
                pixel_format: Some("yuv420p".to_string()),
                color_transfer: None,
                hdr: false,
                nominal_frame_rate: Some("30/1".to_string()),
                average_frame_rate: Some("30/1".to_string()),
                average_frame_rate_milli: Some(30_000),
                frame_rate_mode: VideoFrameRateMode::ConstantOrUndetermined,
                bit_rate: Some(8_000_000),
                default: true,
            },
            video_stream_count: 1,
            audio_streams: Vec::new(),
            subtitle_streams: Vec::new(),
            chapter_count: 0,
            attached_picture_count: 0,
            policy: VideoFirstReleasePolicy::default(),
            warnings: Vec::new(),
            blocking_reasons: Vec::new(),
        }
    }
}
