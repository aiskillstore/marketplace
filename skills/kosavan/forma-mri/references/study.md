# Study-specific inputs

All numbers refer to the **same input** and the order in Forma. Series IDs come from `--list`, sorted by DICOM series number with UID as a tie breaker. Slice indices start at 1. When possible, images follow increasing position along the plane normal. Otherwise they follow instance order. A stack with inconsistent positions, orientation or spacing cannot be used for reconstruction. The original DICOM files are never edited.

## Link notes to slices

Use `--notes notes.json` with a UTF-8 array. Each entry has a title up to 60 characters and text up to 360 characters. Enter plain text on one line per field. To mark a region, include x, y and r together, in original image pixels from the top left. The circle is optional. Verify the referenced slice before adding a mark. Never assign a clinical observation to a guessed location.

```json
[
  {
    "title": "Reference view",
    "text": "Compare this slice with the two adjacent views.",
    "series": 1, "frame": 4,
    "x": 42, "y": 45, "r": 10
  }
]
```

These coordinates are a format example only. If the user supplies a clinical report, retain attribution and uncertainty and include only information the user wants in the output. Remove identifiers and dates. If a finding has no verified frame, keep it out of the linked notes. Do not invent missing findings.

## Reconstruct an illustrative model

Use `--contours contours.json` after installing `scipy` and `scikit-image`. This is a separate, optional path for reviewed outlines. Choose one **regular** series with known spacing. Use polygons drawn on that exact stack, with at least two distinct slices per structure. Each entry is one closed polygon in image pixel coordinates. The final edge closes automatically. The renderer interpolates a signed distance field between contours, smooths it, caps the ends, extracts triangle surfaces and fits all parts into the same view. Verify intermediate slices, boundaries, missing structures and the resulting model. Sparse polygons can distort the shape. The axes follow the image stack, not standardized patient directions. Do not use the model for measurements.

Synthetic format example for a 96 × 96 series, not a medical segmentation:

```json
{
  "series": 1,
  "parts": [{
    "title": "Example shape",
    "kind": 0,
    "slices": {
      "2": [[20,25],[62,21],[70,48],[38,61],[19,49]],
      "3": [[18,24],[63,20],[72,48],[39,63],[18,51]],
      "4": [[22,28],[60,26],[69,48],[39,60],[20,45]]
    }
  }]
}
```

To import prepared geometry instead, pass `--surfaces surfaces.json` containing an array of 1–32 objects. Supply `title`, `kind` (0 ivory, 1 turquoise, 2 violet, 3 rose), `point` (three numeric label anchor coordinates), and three standard Base64 buffers. Field `p` contains XYZ vertices as little-endian float32 triples, `i` contains counterclockwise triangle indices as little-endian uint16 triples, `a` contains a uint8 shading value per vertex (255 for unshaded). Use at most 65,535 vertices and 160,000 triangles per part. Center the shared model at the origin with Y up, Z facing the default front view and a longest dimension near 136 display units. External meshes do not register themselves to slices. Validate provenance and alignment before use.
