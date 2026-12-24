# Exercise discovery and consolidation

Staged for the same release as the WHOOP text export. No production data changes are needed to enable the new catalogue. The app combines its synced records with stable local movement IDs on every device. Release the same build to both accounts before assigning new movements.

## Catalogue

The supplement in src/data/home-library.json contains 223 exercises. It includes 20 silent MP4s with posters from [Workout Free Videos](https://github.com/namnq/workout-free-videos) under CC0. Each source_file records the original path. Checksums were compared to the source manifest and still frames sampled. The clips use synthetic models. They have not been certified for coaching. The 51 YouTube references come from [Kinetic Place](https://github.com/kinetic-place/exercises-db), with its MIT notice in public/KINETIC-LICENSE.txt. Their source_file is the upstream UUID. Only links and metadata are bundled for these. Check availability, suitability and embedding on the target devices. The other 152 exercises have written cues.

The Kit matched filter compares listed dependencies to My gym. It does not confirm a particular station's dimensions, load ratings or attachment compatibility. Check the setup before training. The seven training goals are suggested categories. A movement can appear in several. History filters use completed logs and sets available to this profile, including old equivalent IDs.

## Old recordings

The 24 December 2026 read-only comparison covered 335 active database entries in 137 groups. The first entry per group in src/data/exercise-aliases.json is preferred. The app checks the IDs and names, keeps a fallback if a record is missing and folds equivalent movements into one result. See duplicate-review.csv for 198 old entries, including recordings with different presenters. Import both ID columns as text to preserve leading zeros. Another built-in pec deck listing is folded into the machine entry.

The original records are retained for session references. Saved favourites, history-based suggestions and previous performance use aliases. Distinct grip, stance, loading and support variations remain separate. The older source labels distinguish female collections, but a general collection label cannot confirm a male presenter. The recordings were compared using catalogue descriptions, movement cues and storage metadata. This was not a frame-by-frame review of the legacy collection.

Conflicting footage for frog and piriformis variations is hidden pending review. Check IDs 0798 and 1130, 0802 and 0813, 0814 and 1142. Only one of each pair may match the clip. Keep their movements separate where the setup differs.

## Storage cleanup after rollout

No videos have been deleted. The 195 superseded storage objects matched by path total 890,729,775 bytes. Three additional paths were missing. The figure is a ceiling before checking other references. Two matching size and storage tag pairs cover 27,804,374 bytes of the total. Different recordings of the same movement are also candidates.

1. Recheck the review CSV against current active and archived exercises, programme snapshots, URL references and storage paths. Review the actual preferred recording for each group and confirm it plays. Retain any distinct variation or shared object.
2. Back up each superseded object and its old exercise row outside the bucket. Validate restoration before deletion.
3. Keep stable exercise IDs and point old media references to the surviving demo. Check previously assigned programmes and workout logs on two refreshed devices. Exclude objects still in use by any client or record.
4. Remove only confirmed unreferenced objects through the Storage API. Measure the actual reclaimed amount. No bucket or table reset is required.

## Verification

Run npm run check. tests/mobile_v5.py covers discovery, demo previews and the WHOOP export using test accounts and a simulated YouTube frame. Recheck the live embeds, iPhone Safari layout, history filters and older assigned plans before removing any media.
