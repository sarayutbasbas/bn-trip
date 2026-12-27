# BN-TRIP releases

For each app update, increment the patch version once before the release build
with `npm version patch --no-git-tag-version --ignore-scripts` unless the
version was already bumped for this release. Commit both package files.
Build and test the changes, push to main, then verify the Vercel production
deployment for that commit and check that /version.json on trip.basnana.com
and bn-trip.vercel.app matches the release.
