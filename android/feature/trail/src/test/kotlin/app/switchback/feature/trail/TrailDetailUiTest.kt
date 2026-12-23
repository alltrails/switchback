package app.switchback.feature.trail

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import app.switchback.core.data.testing.InMemoryPreferencesRepository
import app.switchback.core.data.testing.InMemorySavedTrailsRepository
import app.switchback.core.data.testing.InMemoryTrailRepository
import app.switchback.core.designsystem.theme.SwitchbackTheme
import app.switchback.core.model.preview.PreviewTrails
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xxhdpi")
class TrailDetailUiTest {
    @get:Rule val compose = createComposeRule()

    private val saved = InMemorySavedTrailsRepository()
    private var started: String? = null
    private var backed = false

    private fun launch(id: String, trails: InMemoryTrailRepository = InMemoryTrailRepository()) {
        compose.setContent {
            SwitchbackTheme {
                TrailDetailRoute(
                    trailId = id,
                    trails = trails,
                    saved = saved,
                    preferences = InMemoryPreferencesRepository(),
                    onBack = { backed = true },
                    onStartHike = { started = it },
                )
            }
        }
        compose.waitUntil(5_000) {
            compose.onAllNodesWithContentDescription("Back").fetchSemanticsNodes().isNotEmpty() &&
                (compose.onAllNodesWithText("Trail not found").fetchSemanticsNodes().isNotEmpty() ||
                    compose.onAllNodesWithTag("start-hike").fetchSemanticsNodes().isNotEmpty())
        }
    }

    @Test fun showsTitleAndStartsAHike() {
        launch(PreviewTrails.ridgeLoop.id)
        compose.onAllNodesWithText("Kestrel Ridge Loop").onFirst().assertIsDisplayed()
        compose.onNodeWithTag("start-hike").performClick()
        assertEquals(PreviewTrails.ridgeLoop.id, started)
    }

    @Test fun showsElevationSectionWhenProfileIsPresent() {
        launch(PreviewTrails.ridgeLoop.id)
        compose.onNodeWithText("Elevation profile").assertIsDisplayed()
    }

    @Test fun omitsElevationSectionWhenProfileIsMissing() {
        val flatTrail = PreviewTrails.ridgeLoop.copy(id = "flat-trail", elevationProfile = emptyList())
        launch(flatTrail.id, InMemoryTrailRepository(listOf(flatTrail)))
        compose.onNodeWithText("Elevation profile").assertDoesNotExist()
    }

    @Test fun savingToggles() {
        launch(PreviewTrails.ridgeLoop.id)
        compose.onNodeWithContentDescription("Save trail").performClick()
        compose.waitUntil(5_000) { saved.savedTrailIds.value.isNotEmpty() }
        compose.onNodeWithContentDescription("Remove from saved").performClick()
        compose.waitUntil(5_000) { saved.savedTrailIds.value.isEmpty() }
    }

    @Test fun unknownTrailShowsNotFoundAndCanGoBack() {
        launch("missing")
        compose.onNodeWithText("Trail not found").assertIsDisplayed()
        compose.onNodeWithText("Go back").performClick()
        assertTrue(backed)
    }
}
