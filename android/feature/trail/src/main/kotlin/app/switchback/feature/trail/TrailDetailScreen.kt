package app.switchback.feature.trail

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.outlined.CameraAlt
import androidx.compose.material.icons.outlined.Landscape
import androidx.compose.material.icons.outlined.Map
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material.icons.outlined.Straighten
import androidx.compose.material.icons.outlined.Terrain
import androidx.compose.material.icons.automirrored.outlined.TrendingUp
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.switchback.core.designsystem.component.DifficultyBadge
import app.switchback.core.designsystem.component.ElevationChart
import app.switchback.core.designsystem.component.EmptyState
import app.switchback.core.designsystem.component.SaveButton
import app.switchback.core.designsystem.component.PrimaryButton
import app.switchback.core.designsystem.component.SecondaryButton
import app.switchback.core.designsystem.component.StatGrid
import app.switchback.core.designsystem.component.StatItem
import app.switchback.core.designsystem.component.TrailArt
import app.switchback.core.map.TrailMap
import app.switchback.core.model.Format
import app.switchback.core.model.LatLng
import app.switchback.core.model.RouteType
import app.switchback.core.model.Trail
import app.switchback.core.model.Units
import java.util.Locale
import kotlin.math.abs

class TrailDetailActions(
    val onBack: () -> Unit = {},
    val onToggleSaved: () -> Unit = {},
    val onStartHike: () -> Unit = {},
    val onShare: () -> Unit = {},
    val onOpenInMaps: () -> Unit = {},
)

private val HeroHeight = 300.dp
private val SheetOverlap = 28.dp
private val ContentPadding = 20.dp

/** The trail detail screen. Stateless: state in, [actions] out. */
@Composable
fun TrailDetailScreen(
    state: TrailDetailUiState,
    actions: TrailDetailActions,
    modifier: Modifier = Modifier,
) {
    when (state) {
        TrailDetailUiState.Loading -> Surface(modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Box {
                CircularProgressIndicator(Modifier.align(Alignment.Center))
                PlainBackButton(actions.onBack)
            }
        }
        TrailDetailUiState.NotFound -> Surface(modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
          Box {
            EmptyState(
                icon = Icons.Outlined.Landscape,
                title = "Trail not found",
                message = "This trail is no longer in the data. Head back and pick another.",
                modifier = Modifier.align(Alignment.Center),
                action = { PrimaryButton("Go back", actions.onBack) },
            )
            PlainBackButton(actions.onBack)
          }
        }
        is TrailDetailUiState.Content -> TrailContent(state, actions, modifier)
    }
}

@Composable
private fun PlainBackButton(onBack: () -> Unit) {
    IconButton(onClick = onBack, modifier = Modifier.statusBarsPadding().padding(8.dp)) {
        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
    }
}

@Composable
private fun TrailContent(state: TrailDetailUiState.Content, actions: TrailDetailActions, modifier: Modifier) {
    val trail = state.trail
    val listState = rememberLazyListState()
    Scaffold(
        modifier = modifier,
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        bottomBar = { StartBar(actions.onStartHike) },
    ) { padding ->
        Box(Modifier.fillMaxSize()) {
            LazyColumn(
                state = listState,
                modifier = Modifier.fillMaxSize().testTag("trail-detail-list"),
                contentPadding = PaddingValues(bottom = padding.calculateBottomPadding() + 16.dp),
            ) {
                item(key = "hero") { Hero(trail, listState) }
                item(key = "title") { TitleBlock(trail, Modifier.layoutOverlap(SheetOverlap)) }
                item(key = "map") { MapCard(trail) }
                item(key = "stats") { StatsGrid(trail, state.units) }
                if (trail.elevationProfile.size >= 2) {
                    item(key = "elevation") { ElevationSection(trail, state.units) }
                }
                item(key = "about") { AboutSection(trail) }
                item(key = "photos") { PhotosSection(trail) }
                item(key = "getting-there") { GettingThere(trail, actions.onOpenInMaps) }
                item(key = "attribution") { Attribution(trail, state.attribution) }
            }
            HeroTopBar(trail.name, state.saved, listState, actions)
        }
    }
}

/** Pulls a block up over the item above it without leaving a gap below. */
private fun Modifier.layoutOverlap(overlap: androidx.compose.ui.unit.Dp): Modifier = layout { measurable, constraints ->
    val placeable = measurable.measure(constraints)
    val px = overlap.roundToPx()
    layout(placeable.width, placeable.height - px) { placeable.place(0, -px) }
}

@Composable
private fun Hero(trail: Trail, listState: LazyListState) {
    Box(Modifier.fillMaxWidth().height(HeroHeight).clipToBounds()) {
        TrailArt(
            trail.id,
            Modifier.fillMaxSize().graphicsLayer {
                // Parallax: the artwork scrolls at half speed.
                translationY = if (listState.firstVisibleItemIndex == 0) listState.firstVisibleItemScrollOffset * 0.5f else 0f
            },
        )
        Box(
            Modifier.fillMaxWidth().height(120.dp).background(
                Brush.verticalGradient(listOf(MaterialTheme.colorScheme.scrim.copy(alpha = 0.4f), Color.Transparent)),
            ),
        )
    }
}

@Composable
private fun HeroTopBar(title: String, saved: Boolean, listState: LazyListState, actions: TrailDetailActions) {
    val density = androidx.compose.ui.platform.LocalDensity.current
    val solid by remember(listState, density) {
        derivedStateOf {
            val start = with(density) { (HeroHeight - 140.dp).toPx() }
            val range = with(density) { 60.dp.toPx() }
            if (listState.firstVisibleItemIndex > 0) 1f
            else ((listState.firstVisibleItemScrollOffset - start) / range).coerceIn(0f, 1f)
        }
    }
    Row(
        Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.background.copy(alpha = solid))
            .statusBarsPadding()
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        HeroButton { IconButton(onClick = actions.onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") } }
        Text(
            title,
            style = MaterialTheme.typography.titleMedium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f).graphicsLayer { alpha = solid },
        )
        HeroButton { SaveButton(saved, actions.onToggleSaved) }
        HeroButton { IconButton(onClick = actions.onShare) { Icon(Icons.Outlined.Share, "Share trail") } }
    }
}

/** A round, mostly opaque backing so icons stay legible over any artwork. */
@Composable
private fun HeroButton(content: @Composable () -> Unit) {
    Surface(
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.9f),
        contentColor = MaterialTheme.colorScheme.onSurface,
        shadowElevation = 2.dp,
        modifier = Modifier.size(48.dp),
    ) { Box(contentAlignment = Alignment.Center) { content() } }
}

@Composable
private fun TitleBlock(trail: Trail, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        color = MaterialTheme.colorScheme.background,
        shape = RoundedCornerShape(topStart = SheetOverlap, topEnd = SheetOverlap),
    ) {
        Column(
            Modifier.padding(start = ContentPadding, end = ContentPadding, top = 24.dp, bottom = 8.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(trail.name, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.SemiBold)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                Icon(Icons.Outlined.Place, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.primary)
                Text(trail.region, style = MaterialTheme.typography.bodyLarge, color = muted())
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                DifficultyBadge(trail.difficulty)
                Pill(trail.routeType.label)
            }
        }
    }
}

@Composable
private fun MapCard(trail: Trail) {
    Surface(
        modifier = Modifier.fillMaxWidth().padding(horizontal = ContentPadding, vertical = 12.dp).height(210.dp),
        shape = RoundedCornerShape(24.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.onSurface.copy(alpha = 0.1f)),
        shadowElevation = 2.dp,
    ) {
        TrailMap(
            trails = listOf(trail),
            modifier = Modifier.fillMaxSize().semantics { contentDescription = "Map of ${trail.name}" },
            selectedTrailId = trail.id,
            interactive = false,
        )
    }
}

@Composable
private fun StatsGrid(trail: Trail, units: Units) {
    StatGrid(
        stats = listOf(
            StatItem("Length", Format.distance(trail.lengthMeters, units), Icons.Outlined.Straighten),
            StatItem("Elevation gain", Format.elevation(trail.elevationGainMeters, units), Icons.AutoMirrored.Outlined.TrendingUp),
            StatItem("Est. time", Format.duration(trail.estimatedMinutes), Icons.Outlined.Schedule),
            StatItem("Highest point", Format.elevation(trail.maxElevationMeters, units), Icons.Outlined.Terrain),
        ),
        modifier = Modifier.padding(horizontal = ContentPadding, vertical = 8.dp),
    )
}

@Composable
private fun ElevationSection(trail: Trail, units: Units) {
    if (trail.elevationProfile.size < 2) return
    Section("Elevation profile") {
        Surface(
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)),
        ) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ElevationChart(trail.elevationProfile, units, Modifier.fillMaxWidth())
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AboutSection(trail: Trail) {
    Section("About this trail") {
        Text(trail.summary, style = MaterialTheme.typography.bodyLarge)
        if (trail.tags.isNotEmpty()) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(top = 4.dp),
            ) {
                trail.tags.forEach { Pill(tagLabel(it), tinted = true) }
            }
        }
    }
}

@Composable
private fun PhotosSection(trail: Trail) {
    Section("Photos") {
        Row(
            Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            (1..4).forEach { n ->
                TrailArt(
                    "${trail.id}/illustration-$n",
                    Modifier
                        .size(width = 150.dp, height = 112.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .semantics { contentDescription = "Illustration $n, generated artwork" },
                )
            }
        }
        Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Icon(Icons.Outlined.CameraAlt, null, Modifier.size(16.dp).padding(top = 2.dp), tint = muted())
            Text(
                "Illustrations drawn by Switchback, not photos of this trail. Sharing your own photos is coming soon.",
                style = MaterialTheme.typography.bodySmall,
                color = muted(),
            )
        }
    }
}

@Composable
private fun GettingThere(trail: Trail, onOpenInMaps: () -> Unit) {
    Section("Getting there") {
        Surface(
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.onSurface.copy(alpha = 0.08f)),
        ) {
            Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Icon(Icons.Outlined.Place, null, tint = MaterialTheme.colorScheme.primary)
                    Column {
                        Text("Trailhead", style = MaterialTheme.typography.titleSmall)
                        Text(coordinates(trail.trailhead), style = MaterialTheme.typography.bodyMedium, color = muted())
                    }
                }
                SecondaryButton("Open in maps", onOpenInMaps, Modifier.fillMaxWidth(), icon = Icons.Outlined.Map)
            }
        }
    }
}

@Composable
private fun Attribution(trail: Trail, attribution: String) {
    val text = listOf(trail.source, attribution).filter { it.isNotBlank() }.joinToString("\n")
    if (text.isNotEmpty()) {
        Text(
            text,
            style = MaterialTheme.typography.bodySmall,
            color = muted(),
            textAlign = TextAlign.Start,
            modifier = Modifier.fillMaxWidth().padding(horizontal = ContentPadding, vertical = 24.dp),
        )
    }
}

@Composable
private fun StartBar(onStartHike: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.surface, shadowElevation = 8.dp) {
        Box(Modifier.navigationBarsPadding().padding(horizontal = ContentPadding, vertical = 12.dp)) {
            PrimaryButton(
                text = "Start hike",
                onClick = onStartHike,
                icon = Icons.Filled.PlayArrow,
                modifier = Modifier.fillMaxWidth().testTag("start-hike"),
            )
        }
    }
}

@Composable
private fun Section(title: String, content: @Composable () -> Unit) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = ContentPadding, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(title, style = MaterialTheme.typography.titleLarge)
        content()
    }
}

@Composable
private fun Pill(text: String, tinted: Boolean = false) {
    val primary = MaterialTheme.colorScheme.primary
    Text(
        text,
        style = MaterialTheme.typography.labelLarge,
        color = if (tinted) primary else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.8f),
        modifier = Modifier
            .clip(CircleShape)
            .background(if (tinted) primary.copy(alpha = 0.1f) else MaterialTheme.colorScheme.onSurface.copy(alpha = 0.07f))
            .padding(horizontal = 12.dp, vertical = 6.dp),
    )
}

@Composable
private fun muted(): Color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.65f)

private val RouteType.label: String
    get() = when (this) {
        RouteType.LOOP -> "Loop"
        RouteType.OUT_AND_BACK -> "Out and back"
        RouteType.POINT_TO_POINT -> "Point to point"
    }

internal fun tagLabel(tag: String): String = tag.replace('-', ' ').replaceFirstChar { it.uppercase() }

internal fun coordinates(p: LatLng): String {
    val ns = if (p.lat >= 0) "N" else "S"
    val ew = if (p.lng >= 0) "E" else "W"
    return "%.4f° %s, %.4f° %s".format(Locale.US, abs(p.lat), ns, abs(p.lng), ew)
}
