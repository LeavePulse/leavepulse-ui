export { default as LayoutCanvas } from "./components/LayoutCanvas.vue"
export { default as LpAddressInput, type AddressInputPart } from "./components/LpAddressInput.vue"
export { default as LpCatalogItem, type CatalogItemPart, type CatalogItemStat, type CatalogItemLabels } from "./components/LpCatalogItem.vue"
export { default as LpResultList, type ResultListPart, type ResultListLabels } from "./components/LpResultList.vue"
export { default as LpMcText, type McTextPart } from "./components/LpMcText.vue"
export { default as LpMcTextInput, type McTextInputPart, type McTextInputLabels } from "./components/LpMcTextInput.vue"
export {
  MC_COLORS,
  MC_DECORATIONS,
  editMcText,
  mcColorHex,
  mcGradientAt,
  mcLegacyCodes,
  mcPlainText,
  mcSelectionStyle,
  readMcText,
  snapMcSelection,
} from "./components/mcText"
export type { McDecoration, McEdit, McMarkup, McRun, McSelection, McSelectionStyle, McStyle } from "./components/mcText"
export { default as LpMapPicker, type MapPickerPart } from "./components/LpMapPicker.vue"
export type { MapPickerLabels } from "./components/LpMapPicker.vue"
export {
  OSM_TILES,
  createNominatimProvider,
  emptyAddress,
  formatAddress,
  project,
  tileUrl,
  unproject,
} from "./components/address"
export type {
  AddressField,
  AddressLabels,
  AddressSuggestion,
  AddressValue,
  GeocodeProvider,
  GeocodeQuery,
  LatLon,
  NominatimOptions,
  TileSource,
} from "./components/address"
export { default as LpActionBar, type ActionBarPart } from "./components/LpActionBar.vue"
export type { ActionBarAction, ActionBarLabels } from "./components/LpActionBar.vue"
export { default as LpAlert } from "./components/LpAlert.vue"
export type { AlertPart } from "./components/LpAlert.vue"
export { default as LpAppShell } from "./components/LpAppShell.vue"
export type { AppShellLabels, AppShellPart } from "./components/LpAppShell.vue"
export type { ShellLayout, ShellSide } from "./components/shellLayout"
export type { AdaptiveNav, NavBreakpoint, NavMode, ShellDensity } from "./components/appShell"
export { default as LpAutocomplete } from "./components/LpAutocomplete.vue"
export type { AutocompleteLabels, AutocompleteOption, AutocompleteSelection, AutocompletePart } from "./components/LpAutocomplete.vue"
export { choiceMarker, optionMatches } from "./components/options"
export type { ChoiceMarker, LpOptionBase, OptionBadge, OptionSelection } from "./components/options"
export { default as LpAvatar, type AvatarPart } from "./components/LpAvatar.vue"
export { default as LpAvatarGroup, type AvatarGroupPart } from "./components/LpAvatarGroup.vue"
export type { AvatarGroupItem, AvatarGroupLabels } from "./components/LpAvatarGroup.vue"
export { default as LpBadge, type BadgePart } from "./components/LpBadge.vue"
export type { BadgeLabels } from "./components/LpBadge.vue"
export { default as LpBreadcrumbs } from "./components/LpBreadcrumbs.vue"
export type { BreadcrumbsLabels, Crumb, BreadcrumbsPart } from "./components/LpBreadcrumbs.vue"
export { default as LpButton } from "./components/LpButton.vue"
export type { ButtonLabels } from "./components/LpButton.vue"
export { default as LpCalendar, type CalendarPart } from "./components/LpCalendar.vue"
export type { CalendarLabels } from "./components/calendar"
export { default as LpCard } from "./components/LpCard.vue"
export { default as LpChart } from "./components/LpChart.vue"
export type { ChartPointEvent, ChartPart } from "./components/LpChart.vue"
export type { ChartText } from "./components/LpChart.vue"
export type { ChartExportOptions } from "./components/LpChart.vue"
export { backgroundOf, csvField, downloadFile, fileStem, inlineSvg, resolveCssColor, svgToPng, toCsv } from "./components/exportData"
export type { CsvColumn, CsvOptions, RasterOptions } from "./components/exportData"
export {
  CHART_PALETTE,
  axisTicks,
  formatTick,
  niceScale,
} from "./components/chart"
export type { ChartAxis, ChartPoint, ChartSeries } from "./components/chart"
export { chartSummary, markerIndex } from "./components/chart"
export type { ChartAnnotation, ChartBand, ChartMarker, ChartThreshold } from "./components/chart"
export { chartView, lttbIndices, minMaxBuckets, panRange, slotOf, sourceOf, zoomRange } from "./components/chartWindow"
export type { ChartDownsample, ChartRange, ChartView } from "./components/chartWindow"
export { useChartSync } from "./composables/useChartSync"
export { createLinkedView, linkChart, linkLog, linkPipeline, linkTable, linkTopology, provideLinkedView, useLinkedView } from "./composables/useLinkedView"
export type { LinkChartOptions, LinkLogOptions, LinkPipelineOptions, LinkedCanvas, LinkedEntity, LinkedId, LinkedMoment, LinkedView } from "./composables/useLinkedView"
export { default as LpCheckbox, type CheckboxPart } from "./components/LpCheckbox.vue"
export { default as LpCodeBlock, type CodeBlockPart } from "./components/LpCodeBlock.vue"
export type { CodeBlockLabels } from "./components/LpCodeBlock.vue"
export type { CodeLang } from "./components/codeHighlight"
export type { CodeCompletion, CodeCursor, CodeHover, CodeHoverAt, CodeLockedEdit, CodeLockedLines } from "./components/codeEditing"
export { tokenizeLines } from "./components/codeHighlight"
export { default as LpColorPicker, type ColorPickerPart } from "./components/LpColorPicker.vue"
export type { ColorPickerLabels } from "./components/LpColorPicker.vue"
export {
  clampHsv,
  DEFAULT_SWATCHES,
  formatColor,
  hsvToHsl,
  hsvToRgb,
  isLight,
  normalizeHue,
  opaqueCss,
  parseColor,
  parseHex,
  rgbToHex,
  rgbToHsv,
} from "./components/color"
export type { ColorFormat, Hsv, Rgb } from "./components/color"
export { default as LpCommandPalette } from "./components/LpCommandPalette.vue"
export type { CommandPalettePart } from "./components/LpCommandPalette.vue"
export type { Command, CommandFetcher, CommandImage, PaletteLabels } from "./components/LpCommandPalette.vue"
export { applyQueryFilters, highlightParts, parseCommandQuery, parsePaletteQuery, rankCommandItems } from "./components/commandSearch"
export { commandHasPreview, pushRecent, readRecent, toRecentItem } from "./components/commandPalette"
export type { PaletteFact, PaletteStat, PreviewableCommand, RecentEntry, RecentItem } from "./components/commandPalette"
export { default as LpPalettePreview, type PalettePreviewPart } from "./components/LpPalettePreview.vue"
export { default as LpPaletteHeader, type PaletteHeaderPart } from "./components/LpPaletteHeader.vue"
export { default as LpPaletteFacts, type PaletteFactsPart } from "./components/LpPaletteFacts.vue"
export { default as LpPaletteStats, type PaletteStatsPart } from "./components/LpPaletteStats.vue"
export { default as LpPaletteSwatches, type PaletteSwatchesPart } from "./components/LpPaletteSwatches.vue"
export { default as LpKeys, type KeysPart } from "./components/LpKeys.vue"
export { comboKeys, comboSteps } from "./components/keys"
export type { CommandSearchTerms, HighlightPart, PaletteQuery, SearchableCommand } from "./components/commandSearch"
export { default as LpConfirmDialog } from "./components/LpConfirmDialog.vue"
export type { ConfirmLabels, ConfirmDialogPart } from "./components/LpConfirmDialog.vue"
export { default as LpConfirmHost } from "./components/LpConfirmHost.vue"
export { confirm, useConfirm } from "./components/confirm"
export type { ConfirmOptions } from "./components/confirm"
export { default as LpContextMenu } from "./components/LpContextMenu.vue"
export type { ContextMenuItemDef, ContextMenuPart } from "./components/LpContextMenu.vue"
export { default as LpPageMenu } from "./components/LpPageMenu.vue"
export { usePageMenu, pageMenuContext, isEmbedded, PAGE_MENU_LABELS } from "./composables/pageMenu"
export type { PageMenuContext, PageMenuItems, PageMenuLabels, PageMenuOptions, PageMenu } from "./composables/pageMenu"
export { joinMenus, MENU_LABELS, menuItemBuilders, useMenuItems } from "./components/menuItems"
export type { MenuItemBuilders, MenuItemContext, MenuLabels, UseMenuItems } from "./components/menuItems"
export { default as LpDatePicker, type DatePickerPart } from "./components/LpDatePicker.vue"
export type { DatePickerLabels } from "./components/LpDatePicker.vue"
export { default as LpDateRangePicker, type DateRangePickerPart } from "./components/LpDateRangePicker.vue"
export type { DateRangePickerLabels } from "./components/LpDateRangePicker.vue"
export { default as LpRangeCalendar, type RangeCalendarPart } from "./components/LpRangeCalendar.vue"
export type { RangeCalendarLabels } from "./components/LpRangeCalendar.vue"
export {
  clampRange,
  dayAllowed,
  defaultDatePresets,
  defaultRangePresets,
  formatRange,
  normalizeRange,
  sameRange,
} from "./components/dateRange"
export type {
  DatePreset,
  DatePresetLabels,
  DateRange,
  DateRangePreset,
  DateRangePresetLabels,
  DayRules,
} from "./components/dateRange"
export { default as LpDisclosure, type DisclosurePart } from "./components/LpDisclosure.vue"
export { default as LpDivider, type DividerPart } from "./components/LpDivider.vue"
export { default as LpDrawer } from "./components/LpDrawer.vue"
export type { DrawerLabels, DrawerPart } from "./components/LpDrawer.vue"
export type { PullFrom } from "./components/drawerPull"
export { default as LpDropdownMenu } from "./components/LpDropdownMenu.vue"
export type { MenuItem, DropdownMenuPart } from "./components/LpDropdownMenu.vue"
export { default as LpDropzone, type DropzonePart } from "./components/LpDropzone.vue"
export type { DropzoneLabels } from "./components/LpDropzone.vue"
export { readFolder, splitDrop, type DroppedFile, type DroppedFolder, type DropSplit } from "./composables/droppedFolders"
export { backgroundTasks, createTaskStore, type TaskHandle, type TaskItem, type TaskOptions, type TaskPatch, type TaskStatus, type TaskStore, type TaskStoreOptions } from "./composables/useBackgroundTasks"
export { default as LpTaskList, type TaskListLabels, type TaskListPart } from "./components/LpTaskList.vue"
export { default as LpTaskBadge, type TaskBadgeLabels } from "./components/LpTaskBadge.vue"
export { default as LpEmptyState } from "./components/LpEmptyState.vue"
export type { EmptyStatePart } from "./components/LpEmptyState.vue"
export { default as LpFileTree } from "./components/LpFileTree.vue"
export type { FileTreeDropFiles, FileTreeMove, FileTreeSummary, FileTreePart } from "./components/LpFileTree.vue"
export type { FileTreeLabels } from "./components/LpFileTree.vue"
export type { CheckState, FileNode, FileTreeDelta, FileTreeFilter, NodeStats } from "./components/fileTree"
export {
  ancestorIds,
  applyFileTreeDelta,
  checkedCount,
  checkStateOf,
  computeStats,
  fileIcon,
  formatModified,
  formatSize,
  sortNodes,
  subtreeIds,
  subtreeSize,
} from "./components/fileTree"
export { default as LpFieldNotice, type FieldNoticePart } from "./components/LpFieldNotice.vue"
export { default as LpDraftNotice, DRAFT_NOTICE_LABELS, type DraftNoticeLabels, type DraftNoticePart } from "./components/LpDraftNotice.vue"
export { default as LpFormField } from "./components/LpFormField.vue"
export type { FormFieldPart } from "./components/LpFormField.vue"
export { default as LpIcon } from "./components/LpIcon.vue"
export { iconsVersion, registerAllIcons, registerIconCollection, registerIcons } from "./icons"
export { default as LpImageEditor, type ImageEditorPart } from "./components/LpImageEditor.vue"
export type { ImageEditorLabels } from "./components/LpImageEditor.vue"
export type { ImageEditorError, ImageEditorErrorCause } from "./components/imageCrop"
export { default as LpInfraNode, type InfraNodePart } from "./components/LpInfraNode.vue"
export type { InfraNodeData } from "./components/LpInfraNode.vue"
export { default as LpInput, type InputPart } from "./components/LpInput.vue"
export type { InputLabels } from "./components/LpInput.vue"
export { default as LpLightbox } from "./components/LpLightbox.vue"
export type { LightboxLabels, LightboxPart } from "./components/LpLightbox.vue"
export type { LightboxItem } from "./components/lightbox"
export { fileNameOf, isVideoItem } from "./components/lightbox"
export { default as LpLink, type LinkPart } from "./components/LpLink.vue"
export { default as LpLogViewer } from "./components/LpLogViewer.vue"
export { default as LpLogInspector } from "./components/LpLogInspector.vue"
export type { LogInspectorLabels, LogInspectorPart } from "./components/LpLogInspector.vue"
export { compilePattern, findIds, messageShape, structuredPayload, timeMs } from "./components/logTools"
export type { LogExportFormat, LogId, LogIdKind, LogTimeRange, PatternError } from "./components/logTools"
export type { LogLevel, LogLine } from "./components/LpLogViewer.vue"
export type { LogTool, LogTools, LogViewerLabels, LogViewerPart } from "./components/LpLogViewer.vue"
export { parseAnsi } from "./components/ansi"
export type { LogColorRun } from "./components/ansi"
export { countLevels, matchPositions, matchesTerm, ringWindow, stepMatch } from "./components/logSearch"
export { default as LpMediaGallery } from "./components/LpMediaGallery.vue"
export type { MediaGalleryLabels, MediaGalleryPart } from "./components/LpMediaGallery.vue"
export { default as LpModal } from "./components/LpModal.vue"
export type { ModalLabels, ModalPart } from "./components/LpModal.vue"
export { default as LpModalNav, type ModalNavPart } from "./components/LpModalNav.vue"
export type { ModalNavLabels } from "./components/LpModalNav.vue"
export { default as LpNotificationBell, type NotificationBellPart } from "./components/LpNotificationBell.vue"
export { default as LpNotificationFeed } from "./components/LpNotificationFeed.vue"
export type { NotificationFeedPart } from "./components/LpNotificationFeed.vue"
export type {
  NotificationAction,
  NotificationActor,
  NotificationCategory,
  NotificationItem,
  NotificationLabels,
  NotificationMenu,
} from "./components/notifications"
export { default as LpNumberField, type NumberFieldPart } from "./components/LpNumberField.vue"
export type { NumberFieldLabels } from "./components/LpNumberField.vue"
export { default as LpTimeField, type TimeFieldPart } from "./components/LpTimeField.vue"
export { default as LpNumberFlow, type NumberFlowPart } from "./components/LpNumberFlow.vue"
export { default as LpOtpInput, type OtpInputPart } from "./components/LpOtpInput.vue"
export { default as LpPagination } from "./components/LpPagination.vue"
export type { PaginationLabels, PaginationPart } from "./components/LpPagination.vue"
export { default as LpPasswordInput, type PasswordInputPart } from "./components/LpPasswordInput.vue"
export type { PasswordInputLabels } from "./components/LpPasswordInput.vue"
export { default as LpPie } from "./components/LpPie.vue"
export type { SliceEvent, PiePart } from "./components/LpPie.vue"
export type { PieText } from "./components/LpPie.vue"
export { resolveSlices } from "./components/chart"
export type { PieSlice, ResolvedSlice } from "./components/chart"
export { default as LpPhoneInput, type PhoneInputPart } from "./components/LpPhoneInput.vue"
export type { PhoneDetail, PhoneInputLabels } from "./components/LpPhoneInput.vue"
export { filterCountries, flagEmoji, loadCountries, matchCountryByValue } from "./components/countries"
export type { Country } from "./components/countries"
export { default as LpPopover, type PopoverPart } from "./components/LpPopover.vue"
export { default as LpProgress, type ProgressPart, type ProgressSegment } from "./components/LpProgress.vue"
export { default as LpRadio, type RadioPart } from "./components/LpRadio.vue"
export { default as LpRadioGroup, type RadioGroupPart } from "./components/LpRadioGroup.vue"
export type { RadioOption } from "./components/LpRadioGroup.vue"
export { default as LpRollingText, type RollingTextPart } from "./components/LpRollingText.vue"
export { default as LpScrollArea, type ScrollAreaPart } from "./components/LpScrollArea.vue"
export { default as LpScrollStrip, type ScrollStripPart } from "./components/LpScrollStrip.vue"
export { default as LpPageScrollbar, type PageScrollbarPart } from "./components/LpPageScrollbar.vue"
export { default as LpSegmented } from "./components/LpSegmented.vue"
export type { SegmentedOption } from "./components/LpSegmented.vue"
export { default as LpSection } from "./components/LpSection.vue"
export type { SectionPart } from "./components/LpSection.vue"
export { default as LpSelect } from "./components/LpSelect.vue"
export type { SelectLabels, SelectOption, SelectSelection, SelectValue, SelectPart } from "./components/LpSelect.vue"
export { fitChips, toggledValues } from "./components/select"
export { default as LpServiceNode, type ServiceNodePart } from "./components/LpServiceNode.vue"
export type { ServiceNodeData } from "./components/LpServiceNode.vue"
export { default as LpShift, type ShiftPart } from "./components/LpShift.vue"
export { default as LpSwap, type SwapPart } from "./components/LpSwap.vue"
export { default as LpHintExample, type HintExamplePart } from "./components/LpHintExample.vue"
export type { HintExampleLabels } from "./components/HintSampleTag.vue"
export { default as LpShortcutsDialog, type ShortcutsDialogPart } from "./components/LpShortcutsDialog.vue"
export type { ShortcutsLabels } from "./components/LpShortcutsDialog.vue"
export { default as LpSidebar } from "./components/LpSidebar.vue"
export type { SidebarItem, SidebarLabels, SidebarPart, SidebarSection, SidebarSectionAction, SidebarSize } from "./components/LpSidebar.vue"
export { default as LpSidebarCard, type SidebarCardPart } from "./components/LpSidebarCard.vue"
export { default as LpSidebarAccount, type SidebarAccountLabels, type SidebarAccountPart } from "./components/LpSidebarAccount.vue"
export { default as LpSidebarMeta, type SidebarMetaPart } from "./components/LpSidebarMeta.vue"
export type { SidebarMetaLabels } from "./components/sidebar"
export type { AppContext } from "./components/sidebar"
export { default as LpContextSwitcher, type ContextSwitcherPart } from "./components/LpContextSwitcher.vue"
export type { ContextSwitcherLabels } from "./components/LpContextSwitcher.vue"
export { default as LpSkeleton, type SkeletonPart } from "./components/LpSkeleton.vue"
export { default as LpSlider, type SliderPart } from "./components/LpSlider.vue"
export { default as LpSlideConfirm, type SlideConfirmPart } from "./components/LpSlideConfirm.vue"
export type { SlideConfirmLabels } from "./components/LpSlideConfirm.vue"
export type { SliderMark } from "./components/SliderStrip.vue"
export { default as LpRangeSlider, type RangeSliderPart } from "./components/LpRangeSlider.vue"
export { default as LpVideoBackdrop, type VideoBackdropPart } from "./components/LpVideoBackdrop.vue"
export { formatClipTime, isNativeLoop, planLoop, seamProgress, seamReached } from "./components/videoBackdrop"
export type { LoopPlan } from "./components/videoBackdrop"
export { default as LpVideoTrim, type VideoTrimPart } from "./components/LpVideoTrim.vue"
export { default as LpVideoCompress, type VideoCompressPart } from "./components/LpVideoCompress.vue"
export type { VideoCompressLabels, VideoCompressPreset } from "./components/LpVideoCompress.vue"
export {
  bitrateForHeight,
  canTranscodeVideo,
  estimateTranscodedBytes,
  probeVideo,
  transcodeVideo,
  transcodedName,
} from "./composables/videoTranscode"
export { createBrowserTranscoder } from "./composables/videoTranscode"
export type { AudioCodecName, BrowserTranscoderOptions, TranscodeVideoOptions, VideoCodecName, VideoContainer, VideoInfo, VideoTranscoder } from "./composables/videoTranscode"
export { default as LpVideoPlayer, type VideoPlayerPart } from "./components/LpVideoPlayer.vue"
export type { VideoPlayerLabels } from "./components/LpVideoPlayer.vue"
export { clearMedia, openMedia, useMediaInput } from "./composables/mediaInput"
export type { MediaErrorCause, MediaInput, MediaOpener, VideoSurface } from "./composables/mediaInput"
export type { Still, StillSize, StillSource } from "./components/videoFrames"
export { useVideoMedia } from "./composables/useVideoMedia"
export type { VideoErrorCause, VideoMedia } from "./composables/useVideoMedia"
export { dragEnd, normalizeRange as normalizeTrimRange, parseClipTime, setEnd } from "./components/videoTrim"
export type { FrameRegion, TimeRange, VideoTrimErrorCause } from "./components/videoTrim"
export { default as LpSparkline, type SparklinePart } from "./components/LpSparkline.vue"
export type { SparklineLabels } from "./components/LpSparkline.vue"
export { default as LpStat, type StatPart } from "./components/LpStat.vue"
export { default as LpStatGroup, type StatGroupPart } from "./components/LpStatGroup.vue"
export { default as LpPage, PAGE_LABELS, PAGE_WIDTH_PX, type PageLabels, type PagePart, type PageWidth } from "./components/LpPage.vue"
export { default as LpInsight, type InsightLabels, type InsightPart } from "./components/LpInsight.vue"
export { default as LpObjectRow, type ObjectRowPart } from "./components/LpObjectRow.vue"
export { default as LpObjectRowGroup } from "./components/LpObjectRowGroup.vue"
export { default as LpPersonRow, PERSON_ROW_LABELS, type PersonRowLabels } from "./components/LpPersonRow.vue"
export { default as LpFilterBar, FILTER_BAR_LABELS, type FilterBarLabels, type FilterBarPart } from "./components/LpFilterBar.vue"
export { activeCount as filterBarActiveCount, filterChips, isSet as filterIsSet, type FilterBarFieldValue, type FilterBarFilter, type FilterBarOption, type FilterBarValue, type FilterChip } from "./components/filterBar"
export { default as LpRatingSummary, RATING_SUMMARY_LABELS, type RatingSummaryLabels, type RatingSummaryPart } from "./components/LpRatingSummary.vue"
export { ratingAverage, ratingBars, type RatingBar } from "./components/ratingSummary"
export { default as LpStepper, type StepperLabels, type StepperPart } from "./components/LpStepper.vue"
export type { Step } from "./components/LpStepper.vue"
export { default as LpSwitch, type SwitchPart } from "./components/LpSwitch.vue"
export { default as LpTable } from "./components/LpTable.vue"
export type { SortState, TableColumn, TableListMode, TablePage, TableQuery } from "./components/LpTable.vue"
export type { TableLabels, TablePart } from "./components/LpTable.vue"
export type { LabelCase } from "./components/labelCase"
export type { TableCellEdit, TableExportOptions, TableSelectionToken } from "./components/LpTable.vue"
export type { ColumnPin, ColumnPreset, GroupOrder, TableLayout } from "./components/tableFeatures"
export { rowWindow } from "./components/tableFeatures"
export type { RowWindow } from "./components/tableFeatures"
export { compareValues } from "./components/tableSort"
export { filterRows, showOnly, shownValues } from "./components/tableFilter"
export type { TableFilters } from "./components/tableFilter"
export { useTableFilterChoice } from "./composables/useTableFilterChoice"
export { resolveRowMenu } from "./components/tableRowMenu"
export type { TableRowMenu, TableRowMenuResult } from "./components/tableRowMenu"
export { default as LpTableOfContents, type TableOfContentsPart } from "./components/LpTableOfContents.vue"
export type { TableOfContentsLabels, TocLink } from "./components/LpTableOfContents.vue"
export { default as LpTabs } from "./components/LpTabs.vue"
export { default as LpBottomNav } from "./components/LpBottomNav.vue"
export type { BottomNavLabels, BottomNavPart } from "./components/LpBottomNav.vue"
export type { TabItem, TabsLabels, TabsPart } from "./components/LpTabs.vue"
export { TABS_LABELS } from "./components/LpTabs.vue"
export { fitTabs, visibleTabCount } from "./components/tabs"
export { default as LpTagsInput, type TagsInputPart } from "./components/LpTagsInput.vue"
export type { TagsInputLabels } from "./components/LpTagsInput.vue"
export { addTags, splitTags } from "./components/tags"
export type { AddTagsOptions, TagDuplicates, TagRejection, TagValidator } from "./components/tags"
export { default as LpTextarea, type TextareaPart, type TextareaLabels } from "./components/LpTextarea.vue"
export type { MentionLabels, MentionPick, MentionSource, MentionSuggestion } from "./components/FieldMentions.vue"
export { default as LpThemeSwitcher, type ThemeSwitcherPart } from "./components/LpThemeSwitcher.vue"
export type { ThemeSwitcherLabels } from "./components/LpThemeSwitcher.vue"
export { default as LpTilt, type TiltPart } from "./components/LpTilt.vue"
export { default as LpToaster } from "./components/LpToaster.vue"
export type { ToasterLabels, ToasterPart, ToasterPosition } from "./components/LpToaster.vue"
export { default as LpTooltip, type TooltipPart } from "./components/LpTooltip.vue"
export { default as LpTour, type TourPart } from "./components/LpTour.vue"
export type { TourContext, TourLabels, TourStep } from "./components/LpTour.vue"
export { holeOf, openContextMenu, panelsAround } from "./components/tour"
export { default as LpHintLayer, type HintLayerPart } from "./components/LpHintLayer.vue"
export { default as LpHints } from "./components/LpHints.vue"
export type { HintsLabels } from "./components/LpHints.vue"
export { HINT_SIGNALS, contextMenuTip, createHintSystem, dropzoneTip, hotkeyTip, noteDropzone, noteHotkeyTarget, hintKey, hintSummary, localHintStorage, paletteTip, provideHintSystem, runningHintSystem, useHintSystem } from "./composables/useHintSystem"
export type {
  HintDelta,
  HintFeature,
  HintLevel,
  HintNews,
  HintNewsShown,
  HintNudge,
  HintOffer,
  HintPage,
  HintRecord,
  HintStorage,
  HintSummary,
  HintSystem,
  HintTip,
  HintSystemOptions,
  HintTiming,
} from "./composables/useHintSystem"
export type { HintLayerLabels, HintNote } from "./components/LpHintLayer.vue"
export { default as LpTooltipProvider } from "./components/LpTooltipProvider.vue"
export { default as LpTopologyCanvas, type TopologyCanvasPart } from "./components/LpTopologyCanvas.vue"
export type {
  CanvasViewport,
  EdgeCategory,
  EdgeObserved,
  TopologyEdge,
  TopologyGroupBy,
  TopologyLabels,
  TopologyLane,
  TopologyLayoutOptions,
  TopologyNode,
  TopologySelectionAction,
  TopologySnapshot,
} from "./components/LpTopologyCanvas.vue"
export {
  clusterGraph,
  diffTopology,
  findEdges,
  findPath,
  neighborhood,
  placeLabels,
  topologyToSvg,
} from "./components/topologyGraph"
export type { DetailLevel, GraphPath, LabelRequest, TopologyDiff } from "./components/topologyGraph"
export { layeredGraph, layeredLayout, type LayeredGraph } from "./components/topologyLayout"
export { default as LpUptimeBar } from "./components/LpUptimeBar.vue"
export type { UptimeBarLabels, UptimeSegment, UptimeStatus, UptimeBarPart } from "./components/LpUptimeBar.vue"

export {
  addLeaf,
  addTab,
  countBlocks,
  countLeaves,
  deserializeLayout,
  makeLayout,
  moveLeaf,
  removeBlock,
  removeLeaf,
  reorderTab,
  resizeAt,
  setActiveTab,
  serializeLayout,
} from "./layout/tree"
export type { Dir, LayoutNode, Leaf, Side, Split } from "./layout/tree"
export { blockTitle, defineBlocks } from "./layout/registry"
export type { BlockDef, BlockRegistry } from "./layout/registry"
export { useLayout } from "./layout/useLayout"
export { useWorkspaces } from "./layout/useWorkspaces"
export type { UseWorkspaces, UseWorkspacesOptions, WorkspaceEntry, WorkspaceExport, WorkspaceSeed, WorkspaceSummary } from "./layout/useWorkspaces"
export { default as LpWorkspaceSwitcher, type WorkspaceSwitcherPart } from "./components/LpWorkspaceSwitcher.vue"
export type { WorkspaceSwitcherLabels } from "./components/LpWorkspaceSwitcher.vue"
export { default as LpInspector } from "./components/LpInspector.vue"
export type { InspectorLabels, InspectorSection, InspectorPart } from "./components/LpInspector.vue"
export { default as LpWindow } from "./components/LpWindow.vue"
export type { WindowLabels, WindowPart } from "./components/LpWindow.vue"
export { WINDOW_DOCKS, clampRect, dockAt, dockedRect, isWindowRect, resizeRect, snapRect, useWindowLayer } from "./composables/windowing"
export type { WindowBounds, WindowDock, WindowEdge, WindowLayer, WindowRect, WindowViewport } from "./composables/windowing"
export type { UseLayout, UseLayoutOptions } from "./layout/useLayout"

// theme engine — themes are JSON (TokenSet), applied at runtime
export {
  applyTheme,
  applyThemeWithTransition,
  revealTransition,
  bootstrapTheme,
  parseTheme,
  serializeTheme,
  THEME_COOKIE,
  themeFromCookie,
  themeToCssRule,
  themeToCssVars,
  useTheme,
} from "./theme/useTheme"
export type { RevealOrigin } from "./theme/useTheme"
export { detectBackdropFilter, GLASS_BACKDROP_ATTR, isBrokenBackdropEngine, NO_BACKDROP_ATTR, setGlassBackdrop } from "./theme/backdrop"
export { DEFAULT_SURFACE } from "./theme/tokens"
export { defineTheme, withBrand } from "./theme/define"
export { STUDIO_BRANDS, STUDIO_CORNERS, STUDIO_MOTION, STUDIO_SIZES, STUDIO_SYSTEM, useThemeStudio } from "./theme/studio"
export type { StudioState, ThemeStudio, ThemeStudioOptions } from "./theme/studio"
export type { ThemeOverrides } from "./theme/define"
export type {
  ColorTokens,
  DensityTokens,
  FontTokens,
  ShapeTokens,
  SurfaceTokens,
  TokenSet,
} from "./theme/tokens"
export { amber, dark, graphite, graphiteLight, light, lime, nord, presets, rose, violet } from "./theme/presets"
export type { PresetName } from "./theme/presets"
export { parseConfig, serializeConfig, UI_CONFIG_VERSION } from "./theme/config"
export type { UiConfig } from "./theme/config"

export { readClipboardText, useClipboard } from "./composables/useClipboard"
export type { CopyOptions, UseClipboard } from "./composables/useClipboard"
export {
  useHotkeys,
  isAppleKeyboard,
  appleModifierLabel,
  activeShortcuts,
  mergeShortcutGroups,
} from "./composables/useHotkeys"
export type { HotkeyBinding, HotkeyHelp, ShortcutEntry, ShortcutGroup } from "./composables/useHotkeys"
export {
  findHotkeyConflicts,
  hotkeyConflicts,
  hotkeySteps,
  matchesCombo,
  matchesHotkey,
  parseCombo,
  pendingHotkey,
  sequenceProgress,
  useAppleKeyboard,
} from "./composables/useHotkeys"
export type { HotkeyConflict, HotkeyStep } from "./composables/useHotkeys"
export { anyModalOpen, topModalElement, useModalLayer } from "./components/modalDepth"
export type { ModalLayer, ModalLayerOptions } from "./components/modalDepth"
export { useGamepadNav } from "./composables/useGamepadNav"
export type { UseGamepadNavOptions } from "./composables/useGamepadNav"
export { focusableIn, nextInDirection } from "./composables/spatialNav"
export type { Box, Direction } from "./composables/spatialNav"
export { provideGlass, useGlass } from "./composables/useGlass"
export { provideOverlayHistory, useOverlayHistory, useStepHistory } from "./composables/useOverlayHistory"
export type { OverlayHistoryMode, OverlayHistoryOptions, ProvideOverlayHistoryOptions, StepHistoryOptions } from "./composables/useOverlayHistory"
export type { HistoryRouter } from "./composables/overlayHistory"
export { lpPropCheck, unknownAttributes } from "./composables/propCheck"
export type { PropCheckOptions } from "./composables/propCheck"
export { LP_CONFIG, lpConfig, mergeConfig, provideLpConfig, useLabels, useLinkComponent, useLpConfig } from "./composables/useLpConfig"
export type { AppIdentity, KitStorage, LabelScope, LpConfig, MediaConfig } from "./composables/useLpConfig"
export { useFillSelection, useLook } from "./looks/look"
export { iconPairs } from "./looks/iconPairs.mjs"
export type { IconPairsOptions } from "./looks/iconPairs.mjs"
export type { Look, LookIcons } from "./looks/look"
export { uk } from "./locales/uk"
export { de, es, pl, ru, KIT_LOCALES, defineLocale, extendLocale } from "./locales"
export type { KitLocaleCode } from "./locales"
export type { FullLabels, KitLabels } from "./locales/uk"
export type { VideoTrimLabels } from "./components/LpVideoTrim.vue"
export { browserSessionStorage, browserStorage, useKitStorage, usePersisted } from "./composables/usePersisted"
export { useTextHistory, type TextHistory, type TextHistoryOptions } from "./composables/useTextHistory"
export { editField, fieldMenuPlan, selectedOrAll, useFieldMenu } from "./composables/useFieldMenu"
export type { UseFieldMenu, FieldMenuKey, FieldMenuOptions, FieldMenuState, FieldMenuStep } from "./composables/useFieldMenu"
export { FieldMenu, useFieldMenuHost } from "./composables/fieldMenuHost"
export { blurIntoMenu, wantsNativeMenu, nativeMenuPolicy, setNativeMenuPolicy } from "./composables/menuRoot"
export type { NativeMenuPolicy } from "./composables/menuRoot"
export { useCloseGuard } from "./composables/useCloseGuard"
export { useOptimisticToggle } from "./composables/useOptimisticToggle"
export { useActionFailure } from "./composables/actionFailure"
export { useConfirmPress } from "./composables/confirmPress"
export type { ConfirmPress, ConfirmPressMode, ConfirmPressOptions, ConfirmPressState } from "./composables/confirmPress"
export type { CloseGuard, CloseGuardLabels } from "./composables/useCloseGuard"
export { usePageGuard, type GuardRouter, type PageGuardLabels, type PageGuardOptions } from "./composables/usePageGuard"
export type { PersistedOptions } from "./composables/usePersisted"
export { useMergedClass, useMergedAttrs, mergeClass } from "./composables/useMergedClass"
export { anchorPattern, stripDisallowed, useInputFilter } from "./composables/useInputFilter"
export { usePaintSelect } from "./composables/usePaintSelect"
export { useDragDrop } from "./composables/useDragDrop"
export type { DropPlace, UseDragDropOptions } from "./composables/useDragDrop"
export type { UsePaintSelectOptions } from "./composables/usePaintSelect"
export { LP_FIELD, fieldMessageId, provideField, useField, useFieldControl } from "./composables/useField"
export { FIELD_NOTICE_MS, useFieldNotice } from "./composables/useFieldNotice"
export type { FieldNotice, FieldNoticeOptions, FieldNoticeTone } from "./composables/useFieldNotice"
export type { FieldContext, FieldControlState } from "./composables/useField"
export type { UseInputFilterOptions } from "./composables/useInputFilter"
export { easeOut, easeTravel, easingToken, prefersReducedMotion } from "./composables/easing"
export { useReveal } from "./composables/useReveal"
export { useRevealedValue } from "./composables/useRevealedValue"
export { hints, vHint } from "./composables/useHints"
export type { HintEvent } from "./composables/useHints"
export { scrollParent, scrollToElement } from "./composables/scroll"
export type { ScrollParentOptions, ScrollToElementOptions } from "./composables/scroll"
export { PHONE_LANDSCAPE_QUERY, useMediaQuery, usePhoneLandscape } from "./composables/useMediaQuery"
export { usePrefersReducedMotion } from "./composables/useReducedMotion"
export type { MotionLevel, MotionSetting } from "./composables/motionLevel"
export type { ComponentDefaults } from "./component-defaults"
export { useResizeObserver } from "./composables/useResizeObserver"
export type { UseResizeObserverOptions } from "./composables/useResizeObserver"
export { measuredWindow, rowAt, rowOffsets, useVirtualRows } from "./composables/useVirtualRows"
export type { VirtualRows, VirtualRowsOptions } from "./composables/useVirtualRows"
export { usePointerFrame } from "./composables/usePointerFrame"
export type { PointerFrame, PointerFrameOptions } from "./composables/usePointerFrame"
export { usePortalTarget, useView, viewDocument, viewWindow, type LpView } from "./composables/useView"
export type { UseReveal, UseRevealOptions } from "./composables/useReveal"
export type { UseRevealedValue, UseRevealedValueOptions } from "./composables/useRevealedValue"
export { useAsyncTask } from "./composables/useAsyncTask"
export { useRovingFocus } from "./composables/useRovingFocus"
export type { RovingItem, UseRovingFocusOptions } from "./composables/useRovingFocus"
export { discardFormDraft, hasFormDraft, listFormDrafts, useDraftPeek, useFormDraft } from "./composables/useFormDraft"
export type {
  DraftNoticeModel,
  DraftPeek,
  DraftPeekOptions,
  DraftSource,
  DraftState,
  FormDraftKey,
  FormDraftSession,
  FormDraftSessionOptions,
  UseFormDraft,
  UseFormDraftOptions,
} from "./composables/useFormDraft"
export type { DraftMeta, DraftRecord, DraftStorage, DraftsConfig } from "./composables/draftStorage"
export { DEFAULT_MASK_TOKENS, applyMask, maskDelete, parseMask, useInputMask } from "./composables/useInputMask"
export type { MaskOptions, MaskResult, MaskSpec, MaskToken, MaskTokens, UseInputMaskOptions } from "./composables/useInputMask"
export { deepEqual, schemaErrors, useForm } from "./composables/useForm"
export { cloneRaw } from "./composables/clone"
export type { FieldBinding, FieldRule, FormErrorMessage, FormErrors, FormRules, StandardSchema, UseForm, UseFormOptions } from "./composables/useForm"

export { useSettled } from "./composables/useSettled"
export type { UseSettledOptions } from "./composables/useSettled"
export { useShift } from "./composables/useShift"
export type { ShiftAxis, UseShift, UseShiftOptions } from "./composables/useShift"
export { useTilt } from "./composables/useTilt"
export type { UseTilt, UseTiltOptions } from "./composables/useTilt"
export { useZoomPan } from "./composables/useZoomPan"
export type { UseZoomPan, UseZoomPanOptions } from "./composables/useZoomPan"
export { createGesture, glide, useGesture } from "./composables/useGesture"
export type { Gesture, GestureEnd, GestureOptions, GesturePinch, GestureState, Glide, HoldToDrag } from "./composables/useGesture"
export {
  createDragSession,
  createVelocityTracker,
  DISMISS_RATIO,
  DRAG_HOVER_OPEN_MS,
  FLICK_VELOCITY,
  HOLD_TO_DRAG_MS,
  LONG_PRESS_MS,
  lockAxis,
  MOUSE_SLOP,
  momentumDistance,
  pageAfterSwipe,
  pinchFrame,
  rubberBand,
  rubberClamp,
  shouldDismiss,
  slopFor,
  swipeDirection,
  TOUCH_SLOP,
  wheelPixels,
} from "./composables/gesture"
export type { DismissOptions, DragFrame, DragSession, DragSessionOptions, GestureAxis, GesturePoint, PageSwipeOptions, PinchFrame, SwipeOptions, VelocityTracker } from "./composables/gesture"
export { useScrollStrip } from "./composables/useScrollStrip"
export type { ScrollStrip, ScrollStripOptions } from "./composables/useScrollStrip"
export { useToast } from "./composables/useToast"
export type {
  ToastAction,
  ToastItem,
  ToastMessage,
  ToastOptions,
  ToastVariant,
} from "./composables/useToast"
export type { ToastPromiseMessages } from "./composables/useToast"
export {
  cacheSystemThemes,
  normalizeTheme,
  prefersDarkScheme,
  themeEntries,
} from "./theme/useTheme"
export type { SystemThemes, UseTheme } from "./theme/useTheme"
export { layoutController } from "./layout/useLayout"
export type { LayoutController } from "./layout/useLayout"
export { default as LpThemeProvider, type ThemeProviderPart } from "./components/LpThemeProvider.vue"
export { default as LpFrame, type FramePart } from "./components/LpFrame.vue"
export { default as LpThemeStudio, type ThemeStudioUiPart } from "./components/LpThemeStudio.vue"
export type { ThemeStudioLabels, ThemeStudioPart } from "./components/LpThemeStudio.vue"
export { default as LpThemeStudioSection, type ThemeStudioSectionPart } from "./components/LpThemeStudioSection.vue"
export { isInternalHref, resolveLink } from "./components/link"
export type { LinkTarget, ResolvedLink, RouteLocationLike } from "./components/link"

export { default as LpRepeater, type RepeaterPart } from "./components/LpRepeater.vue"
export type { RepeaterLabels } from "./components/LpRepeater.vue"
export { default as LpConfigForm } from "./components/LpConfigForm.vue"
export {
  CONFIG_FORM_LABELS,
  configFieldId,
  parseConfigFieldId,
  configKey,
  configFieldLabel,
  humanizeKey,
  parseConfigNumber,
  parseConfigBool,
  configValueEquals,
  sameConfigValue,
  isModified,
  formatConfigValue,
  validateConfigValue,
  filterConfigFields,
  groupConfigSections,
  pruneConfigChanges,
  withConfigChange,
  type ConfigField,
  type ConfigFieldType,
  type ConfigFieldOption,
  type ConfigDescriptionNote,
  type ConfigManaged,
  type ConfigManagedBy,
  type ConfigFormLabels,
  type ConfigFormPart,
  type ConfigSection,
} from "./components/configForm"
export type { RepeaterItemKey } from "./composables/useRepeater"

// ── Status and data (group: status) ──
export { default as LpGauge } from "./components/LpGauge.vue"
export type { GaugeLabels, GaugePart } from "./components/LpGauge.vue"
export { default as LpQuota } from "./components/LpQuota.vue"
export type { QuotaLabels, QuotaUiPart } from "./components/LpQuota.vue"
export { default as LpStatus, type StatusPart } from "./components/LpStatus.vue"
export { default as LpRelativeTime, type RelativeTimePart } from "./components/LpRelativeTime.vue"
export { default as LpActivityLine } from "./components/LpActivityLine.vue"
export type { ActivityLineLabels, ActivityLinePart } from "./components/LpActivityLine.vue"
export {
  arcPath,
  capacityThresholds,
  meterFraction,
  toneAt,
  TONE_COLOR,
  TONE_SOFT,
} from "./components/meter"
export type { MeterThreshold, MeterTone } from "./components/meter"
export { TONE_ALIASES, TONES, toneLook, toneOf } from "./components/tone"
export type { Tone, ToneLook, ToneName } from "./components/tone"
export { formatAmount, quotaSegments, quotaState } from "./components/quota"
export type { QuotaPart, QuotaSegment, QuotaState, QuotaUnit } from "./components/quota"
export { compactNumber, decimalMark, formatBytes } from "./components/format"
export type { CompactNumberOptions, FormatBytesOptions } from "./components/format"
export { STATUS_LABELS, STATUS_LOOK } from "./components/status"
export type { StatusKind, StatusLabels, StatusLook } from "./components/status"
export { formatRelativeTime } from "./components/relativeTime"
export type { RelativeTime, RelativeTimeOptions, RelativeUnit } from "./components/relativeTime"

// ── Processes (group: process) ──
export { default as LpPipeline } from "./components/LpPipeline.vue"
export type { PipelineLabels, PipelinePart } from "./components/LpPipeline.vue"
export { default as LpStepMark } from "./components/LpStepMark.vue"
export type { StepMarkStatus, StepMarkPart } from "./components/LpStepMark.vue"
export {
  childProgress,
  connectorFilled,
  currentStepIndex,
  isSettled,
  overallStatus,
  stepElapsed,
} from "./components/pipeline"
export type { PipelineStep, StepStatus } from "./components/pipeline"
export { default as LpLoader, type LoaderPart } from "./components/LpLoader.vue"
export type { LoaderLabels, LoaderSize, LoaderTone, LoaderVariant } from "./components/LpLoader.vue"
export { useLoadingGate } from "./composables/useLoadingGate"
export { useAppUpdate } from "./composables/useAppUpdate"
export type { AppUpdate, AppUpdateOptions } from "./composables/useAppUpdate"
export type { LoadingGateOptions } from "./composables/useLoadingGate"
export { useNow } from "./composables/useNow"
export type { UseNowOptions } from "./composables/useNow"
export { elapsedAt, useElapsed } from "./composables/useElapsed"
export type { Elapsed, ElapsedOptions } from "./composables/useElapsed"
export { tabFocused, useAttention } from "./composables/useAttention"
export type { Attention, AttentionCall, AttentionOptions, AttentionPermission } from "./composables/useAttention"
export { default as LpCountdown } from "./components/LpCountdown.vue"
export type { CountdownLabels, CountdownPart } from "./components/LpCountdown.vue"
export {
  ceilToSecond,
  crossedMilestone,
  DEFAULT_MILESTONES,
  DEFAULT_UNIT_LABELS,
  formatElapsed,
  formatTime,
  msToNextSecond,
  splitTime,
  timeParts,
} from "./components/timeSpan"
export type { TimeFormat, TimePart, TimeSplit, TimeUnit, TimeUnitLabels } from "./components/timeSpan"

// ── Fields and text (group: fields) ──
export { default as LpCopyButton, type CopyButtonPart } from "./components/LpCopyButton.vue"
export type { CopyButtonLabels, CopyValue } from "./components/LpCopyButton.vue"
export { default as LpSecretField, type SecretFieldPart } from "./components/LpSecretField.vue"
export type { SecretFieldLabels } from "./components/LpSecretField.vue"
export { default as LpDataList } from "./components/LpDataList.vue"
export type { DataListItem, DataListLabels, DataListPart } from "./components/LpDataList.vue"
export { default as LpEditable, type EditablePart } from "./components/LpEditable.vue"
export type { EditableLabels } from "./components/LpEditable.vue"
export { default as LpTruncate, type TruncatePart } from "./components/LpTruncate.vue"
export { default as LpCodeDisplay, type CodeDisplayPart } from "./components/LpCodeDisplay.vue"
export type { CodeDisplayLabels } from "./components/LpCodeDisplay.vue"
export { formatRemaining, groupCode, middleTruncate, normalizeCode } from "./components/fieldText"

// ── Overlays and look (group: looks) ──
export { default as LpHoverCard, type HoverCardPart } from "./components/LpHoverCard.vue"
export { default as LpIdenticon, type IdenticonPart } from "./components/LpIdenticon.vue"
export { hashString, identicon, identiconRects, identiconSvg } from "./components/identicon"
export type { Identicon, IdenticonOptions, IdenticonSvgOptions } from "./components/identicon"
export { default as LpQrCode, type QrCodePart, type QrCodeLabels } from "./components/LpQrCode.vue"
export { default as LpQrScanner, type QrScannerPart, type QrScannerLabels, type QrScannerState, type QrScanResult, type QrCamera, type QrReader, type QrReading } from "./components/LpQrScanner.vue"
export { encodeQr, qrCapacity, qrPath, qrSvg } from "./components/qrcode"
export type { QrEcc, QrEncodeOptions, QrMatrix, QrSvgOptions } from "./components/qrcode"
export { decodeQrMatrix } from "./components/qrDecode"
export type { QrDecoded } from "./components/qrDecode"
export { decodeQrImage } from "./components/qrLocate"
export type { QrFound, QrPixels, QrPoint } from "./components/qrLocate"
export { default as LpShaderBackdrop, type ShaderBackdropPart } from "./components/LpShaderBackdrop.vue"
export { PRESET_NAMES as SHADER_PRESETS } from "./components/shaderBackdrop"
export type { ShaderPreset } from "./components/shaderBackdrop"
export { default as LpCollapse } from "./components/LpCollapse.vue"
export { pseudoLocalize } from "./composables/pseudoLocale"
export type { PseudoOptions } from "./composables/pseudoLocale"

// ── Text effects (group: text) ──
export { default as LpTextReveal, type TextRevealPart } from "./components/LpTextReveal.vue"
export { default as LpShinyText, type ShinyTextPart } from "./components/LpShinyText.vue"
export { default as LpTypewriter, type TypewriterPart } from "./components/LpTypewriter.vue"
export { default as LpScramble, type ScramblePart } from "./components/LpScramble.vue"
export { useScramble } from "./composables/useScramble"
export type { UseScramble, UseScrambleOptions } from "./composables/useScramble"
export { useInView } from "./composables/useInView"
export type { UseInView } from "./composables/useInView"
export { bindTauriIdle, bindWindowIdle, LP_IDLE_BLUR_DELAY_MS, LP_IDLE_FOCUS_CHECK_MS, lpIdle, lpUnseen, setLpIdle, useLpIdle } from "./composables/idle"
export type { LpIdleReason, TauriIdleWindow, UseLpIdle } from "./composables/idle"
export { lpEvery, lpFollow, lpFrame } from "./composables/scheduler"
export type { LpEveryOptions, LpFollow } from "./composables/scheduler"
export {
  graphemes,
  planScramble,
  randomGlyph,
  scrambleFrame,
  seededRandom,
  settledCells,
  SCRAMBLE_GLYPHS,
} from "./components/scramble"
export type { ScrambleCell, ScrambleFrameCell, ScrambleOptions } from "./components/scramble"

// ── Layout and card effects (group: layout) ──
export { default as LpDock, type DockPart } from "./components/LpDock.vue"
export type { DockItem } from "./components/LpDock.vue"
export { dockSize, magneticOffset } from "./components/dock"
export { default as LpMasonry, type MasonryPart } from "./components/LpMasonry.vue"
export { masonryColumnCount, placeMasonry } from "./components/masonry"
export type { MasonryColumns, MasonryPlacement } from "./components/masonry"
export { default as LpRevealOnScroll } from "./components/LpRevealOnScroll.vue"
export { revealFrom, revealTo, staggerDelay } from "./components/reveal"
export type { RevealDirection, RevealPreset } from "./components/reveal"
export { default as LpSpotlight, type SpotlightPart } from "./components/LpSpotlight.vue"
export { default as LpGlowBorder, type GlowBorderPart } from "./components/LpGlowBorder.vue"
export { default as LpMagnetic } from "./components/LpMagnetic.vue"
export { spotlightPoint, useSpotlight } from "./composables/useSpotlight"
export type { UseSpotlight, UseSpotlightOptions } from "./composables/useSpotlight"

export { default as LpCommandScope } from "./components/LpCommandScope.vue"
export { createPaletteRegistry, usePaletteCommands, mergePaletteCommands } from "./composables/usePaletteCommands"
export { commandShortcuts, commandToHotkey, commandToMenuItem, commandToPalette, useCommands } from "./composables/useCommands"
export type { AppCommand, UseCommandsOptions } from "./composables/useCommands"
export type { PaletteRegistry, PaletteControlLabels, PaletteControlOptions } from "./composables/usePaletteCommands"
export { PALETTE_MODES } from "./components/commandPalette"
export type { PaletteMode } from "./components/commandPalette"
export { searchCommandItems, swapCommandLayout } from "./components/commandSearch"
export type { CommandPrompt } from "./components/LpCommandPalette.vue"

export { usePaletteTheme } from "./theme/palette"
export { default as LpPaletteTheme, type PaletteThemePart } from "./components/LpPaletteTheme.vue"
export type { PaletteThemeLabels } from "./components/LpPaletteTheme.vue"

export { vPalette } from "./composables/usePaletteCommands"
export type { PaletteTargetOptions } from "./composables/usePaletteCommands"
export { menuPaletteCommands } from "./components/commandPalette"

export type { PreviewableThemeStudio } from "./theme/studio"
export { default as LpPasswordStrength, type PasswordStrengthPart } from "./components/LpPasswordStrength.vue"
export { defaultPasswordRules, passwordStrength, PASSWORD_LEVELS, PASSWORD_STRENGTH_LABELS } from "./components/passwordStrength"
export type { PasswordLevel, PasswordRule, PasswordStrength, PasswordStrengthLabels } from "./components/passwordStrength"
export { default as LpImageCompare } from "./components/LpImageCompare.vue"
export type { ImageCompareLabels, ImageComparePart } from "./components/LpImageCompare.vue"
export { default as LpReactions, type ReactionsPart } from "./components/LpReactions.vue"
export type { Reaction, ReactionsLabels } from "./components/LpReactions.vue"
export { default as LpWheelPicker, type WheelPickerPart } from "./components/LpWheelPicker.vue"
export type { WheelOption } from "./components/LpWheelPicker.vue"
export { default as LpSortableList } from "./components/LpSortableList.vue"
export type { SortableListLabels } from "./components/LpSortableList.vue"
export { default as LpSplitPane, type SplitPanePart } from "./components/LpSplitPane.vue"
export type { SplitPaneLabels } from "./components/LpSplitPane.vue"
export { default as LpAgentStatus, type AgentStatusPart } from "./components/LpAgentStatus.vue"
export type { AgentState, AgentStatusLabels } from "./components/LpAgentStatus.vue"
export { default as LpChatComposer, type ChatComposerPart } from "./components/LpChatComposer.vue"
export type { ChatComposerLabels, ChatMessageDraft } from "./components/LpChatComposer.vue"
export { default as LpGhostInput, type GhostInputPart } from "./components/LpGhostInput.vue"
export type { GhostInputLabels, GhostSuggest } from "./components/LpGhostInput.vue"
export { useSound } from "./sound/useSound"
export type { SoundConfig, UseSound } from "./sound/useSound"
export { packSound, patchLength, ROLE_LEVEL, SOUND_NAMES, SOUND_PACK_DESCRIPTIONS, SOUND_PACK_NAMES, SOUND_PACKS } from "./sound/patches"
export type { PackSound, Patch, SoundName, SoundPack, Voice } from "./sound/patches"
export { playPatch } from "./sound/engine"
export { default as LpSoundToggle, type SoundTogglePart } from "./components/LpSoundToggle.vue"
export type { SoundToggleLabels } from "./components/LpSoundToggle.vue"
export { default as LpCarousel } from "./components/LpCarousel.vue"
export type { CarouselLabels, CarouselPart } from "./components/LpCarousel.vue"
export { default as LpRating, type RatingPart } from "./components/LpRating.vue"
export type { RatingLabels } from "./components/LpRating.vue"
export { default as LpSignaturePad, type SignaturePadPart } from "./components/LpSignaturePad.vue"
export type { SignaturePadLabels, SignatureStroke } from "./components/LpSignaturePad.vue"
export { useUi, mergeUiConfig } from "./composables/useUi"
export type { UiOverrides, UiParts } from "./composables/useUi"
export { default as LpShell, type ShellPart } from "./components/LpShell.vue"
export { default as LpShellHeader, type ShellHeaderPart } from "./components/LpShellHeader.vue"
export { default as LpShellSidebar, type ShellSidebarPart } from "./components/LpShellSidebar.vue"
export { default as LpShellMain, type ShellMainPart } from "./components/LpShellMain.vue"
export { default as LpShellAside, type ShellAsidePart } from "./components/LpShellAside.vue"
export { default as LpShellBottom, type ShellBottomPart } from "./components/LpShellBottom.vue"
export { shellGrid, railSticky, insetClasses, SHELL_ROWS } from "./components/shellLayout"
export { confetti } from "./composables/confetti"
export type { ConfettiOptions } from "./composables/confetti"
export { default as LpProgressiveBlur, type ProgressiveBlurPart } from "./components/LpProgressiveBlur.vue"
export { default as LpSwipeDeck } from "./components/LpSwipeDeck.vue"
export type { SwipeDeckLabels, SwipeDeckPart } from "./components/LpSwipeDeck.vue"
export { default as LpPullToRefresh } from "./components/LpPullToRefresh.vue"
export type { PullToRefreshLabels, PullToRefreshPart } from "./components/LpPullToRefresh.vue"
export { default as LpChecklist, type ChecklistPart } from "./components/LpChecklist.vue"
export type { ChecklistItem, ChecklistLabels } from "./components/LpChecklist.vue"
export { default as LpImageTrail, type ImageTrailPart } from "./components/LpImageTrail.vue"
export { default as LpRadialMenu, type RadialMenuPart } from "./components/LpRadialMenu.vue"
export type { RadialMenuItem, RadialMenuLabels } from "./components/LpRadialMenu.vue"
export { default as LpDynamicIsland, type DynamicIslandPart } from "./components/LpDynamicIsland.vue"
export { default as LpLiquidToggle, type LiquidTogglePart } from "./components/LpLiquidToggle.vue"
export { default as LpSkeletonMorph, type SkeletonMorphPart } from "./components/LpSkeletonMorph.vue"
export { default as LpAccordion, type AccordionPart } from "./components/LpAccordion.vue"
export type { AccordionItem } from "./components/LpAccordion.vue"
export { default as LpQuestion } from "./components/LpQuestion.vue"
export type { QuestionLabels, QuestionOption, QuestionPart } from "./components/LpQuestion.vue"
export { default as LpTimeLanes } from "./components/LpTimeLanes.vue"
export type { TimeLane, TimeLaneItem, TimeLanesLabels, TimeLanesPart } from "./components/LpTimeLanes.vue"
export { default as LpTimeline } from "./components/LpTimeline.vue"
export type { TimelineItem, TimelinePart } from "./components/LpTimeline.vue"
export { default as LpBanner, type BannerPart } from "./components/LpBanner.vue"
export type { BannerLabels } from "./components/LpBanner.vue"
export { default as LpCheckboxGroup, type CheckboxGroupPart } from "./components/LpCheckboxGroup.vue"
export type { CheckboxGroupOption } from "./components/LpCheckboxGroup.vue"
export { default as LpButtonGroup, type ButtonGroupPart } from "./components/LpButtonGroup.vue"
export { default as LpSplitButton, type SplitButtonPart } from "./components/LpSplitButton.vue"
export type { SplitButtonLabels } from "./components/LpSplitButton.vue"
export { vBusy } from "./composables/busy"
export type { BusyValue } from "./composables/busy"
export { useDocumentVisible, useOnline, useIdle, useDocumentTitle, usePolling } from "./composables/useEnvironment"
export type { PollingOptions } from "./composables/useEnvironment"
export { useOverlay } from "./components/overlay"
export type { OverlayInstance, OverlayOptions } from "./components/overlay"
export { default as LpOverlayHost } from "./components/LpOverlayHost.vue"
export { default as LpApp } from "./components/LpApp.vue"
export { default as LpConfigProvider } from "./components/LpConfigProvider.vue"
export { default as LpDelta, type DeltaPart } from "./components/LpDelta.vue"
export { deltaDirection, deltaTone, formatDelta } from "./components/delta"
export type { DeltaDirection } from "./components/delta"
export { default as LpBarList } from "./components/LpBarList.vue"
export type { BarListItem, BarListPart } from "./components/LpBarList.vue"
export { default as LpCategoryBar } from "./components/LpCategoryBar.vue"
export type { CategoryBand, CategoryBarPart } from "./components/LpCategoryBar.vue"
export { useUploadQueue } from "./composables/useUploadQueue"
export type {
  ChunkedBeginMeta,
  ChunkedTarget,
  ChunkedUploadOptions,
  ChunkedUploadResult,
  InterruptedUpload,
  UploadContext,
  UploadItem,
  UploadQueue,
  UploadQueueOptions,
  UploadStatus,
} from "./composables/useUploadQueue"
export { default as LpUploadList, type UploadListPart } from "./components/LpUploadList.vue"
export type { UploadListLabels } from "./components/LpUploadList.vue"
export { default as LpConsoleInput } from "./components/LpConsoleInput.vue"
export type { ConsoleCompletion, ConsoleInputLabels, ConsoleInputPart } from "./components/LpConsoleInput.vue"
export { default as LpDiff } from "./components/LpDiff.vue"
export type { DiffLabels, DiffPart } from "./components/LpDiff.vue"
export { default as LpEmailPreview } from "./components/LpEmailPreview.vue"
export type { EmailPreviewLabels, EmailPreviewLetter, EmailPreviewPart } from "./components/LpEmailPreview.vue"
export { diffLines, foldUnchanged } from "./components/diff"
export type { DiffLine, DiffOp, DiffRow } from "./components/diff"
export { default as LpJsonView } from "./components/LpJsonView.vue"
export type { JsonViewLabels, JsonViewPart } from "./components/LpJsonView.vue"
export { default as LpTreeSelect, type TreeSelectPart } from "./components/LpTreeSelect.vue"
export type { TreeSelectLabels, TreeSelectNode } from "./components/LpTreeSelect.vue"
export { default as LpHeatmap } from "./components/LpHeatmap.vue"
export type { HeatmapLabels, HeatmapPart } from "./components/LpHeatmap.vue"
export { default as LpEventCalendar } from "./components/LpEventCalendar.vue"
export type { CalendarEvent, CalendarLane, CalendarMove, EventCalendarLabels, EventCalendarPart } from "./components/LpEventCalendar.vue"
export { default as LpLocaleSelect } from "./components/LpLocaleSelect.vue"
export { default as LpMarquee, type MarqueePart } from "./components/LpMarquee.vue"
export { default as LpPattern, type PatternPart } from "./components/LpPattern.vue"
export { default as LpBentoGrid, type BentoGridPart } from "./components/LpBentoGrid.vue"
export { default as LpBentoCard, type BentoCardPart } from "./components/LpBentoCard.vue"
export { default as LpDeviceFrame, type DeviceFramePart } from "./components/LpDeviceFrame.vue"
export { default as LpHighlight, type TextHighlightPart } from "./components/LpHighlight.vue"
export { default as LpTerminal, type TerminalPart } from "./components/LpTerminal.vue"
export type { TerminalLine } from "./components/LpTerminal.vue"
export { default as LpAnimatedBeam, type AnimatedBeamPart } from "./components/LpAnimatedBeam.vue"
export type { Beam } from "./components/LpAnimatedBeam.vue"
export { default as LpStickyScroll, type StickyScrollPart } from "./components/LpStickyScroll.vue"
export type { StickyStep } from "./components/LpStickyScroll.vue"
export { default as LpMorphCard, type MorphCardPart } from "./components/LpMorphCard.vue"
export type { AccordionLabels } from "./components/LpAccordion.vue"
export type { CheckboxGroupLabels } from "./components/LpCheckboxGroup.vue"
export type { TerminalLabels } from "./components/LpTerminal.vue"
export type { MarqueeLabels } from "./components/LpMarquee.vue"
export type { BarListLabels } from "./components/LpBarList.vue"
export { formatNumber } from "./components/format"
export { toneColor } from "./components/tone"
export { focusAfter, useFocusKeeper, type FocusKeeperOptions } from "./composables/useFocusKeeper"
export { useDialogFocus, pickInitialFocus, findPrimary, PRIMARY_ATTR, NO_ENTER_SUBMIT_ATTR, type DialogInitialFocus, type DialogFocusOptions } from "./composables/dialogFocus"
export { DIALOG_MOTION, SCRIM_MOTION, leaveAsOne } from "./components/overlayMotion"
export { intlHourCycle, useTimeConfig, type ResolvedTime, type TimeConfig } from "./composables/useTimeConfig"
export { dragCarriesFiles, fileMatches, pastedFiles, useFileDrop } from "./composables/useFileDrop"
export type { FileDropOptions, FileRejection, UseFileDrop } from "./composables/useFileDrop"
export type { FileChipsLabels } from "./components/FileChips.vue"
export { default as LpFileChips } from "./components/LpFileChips.vue"
export { chipFileKey, isPictureFile, type ChipFile, type SentFile } from "./components/chipFile"
export type { FileChipPart } from "./components/FileChip.vue"
export { default as LpMarkdown, type MarkdownCodeSlot, type MarkdownLinkSlot, type MarkdownMentionSlot, type MarkdownPart } from "./components/LpMarkdown.vue"
export { codeLangOf, DEFAULT_MENTION, inline as parseMarkdownInline, inlineText as markdownInlineText, parseMarkdown, safeHref, type MarkdownOptions, type MdBlock, type MdInline } from "./components/markdown"
export { default as LpChatMessage, type ChatAuthor, type ChatMessagePart, type ChatMessageSide } from "./components/LpChatMessage.vue"
export { default as LpChatThread, type ChatThreadLabels, type ChatThreadPart } from "./components/LpChatThread.vue"
export type { FileRefusalsLabels } from "./components/FileRefusals.vue"
export { attachmentKey, useAttachments, type AttachmentsOptions, type UseAttachments } from "./composables/useAttachments"
export { pickFiles, type PickFilesOptions } from "./composables/pickFiles"
export { default as LpLiveRegion } from "./components/LpLiveRegion.vue"
export { useAnnounce, type Announcer } from "./composables/useAnnounce"
export { default as LpEmojiPicker, type EmojiItem, type EmojiPickerLabels, type EmojiSet, type EmojiPickerPart } from "./components/LpEmojiPicker.vue"
export { rowIn, rowOut } from "./composables/listMotion"

// LpTable: a column filter that shows nothing at all, distinct from no filter.
export { TABLE_FILTER_NOTHING, showNothing, showsNothing } from "./components/tableFilter"
export { default as LpWaveform, type WaveformLabels, type WaveformPart } from "./components/LpWaveform.vue"
export { audioLevels, decodeLevels, levelOf, levelsOf, type AudioLevelsOptions, type DecodedAudio } from "./composables/audioLevels"
export { default as LpShareBar, type SharePart, type ShareBarPart } from "./components/LpShareBar.vue"
export { paperDarkTheme, paperTheme, softLook } from "./look-soft"
export { graphiteLightTheme, graphiteLook, graphiteTheme } from "./look-graphite"
export { releaseVelocity, springOf, springTransition, useSpring, type Spring, type SpringFeel } from "./composables/useSpring"
export { default as LpImageAccordion, type ImageAccordionItem, type ImageAccordionLabels, type ImageAccordionPart } from "./components/LpImageAccordion.vue"
export { default as LpLiquidGlass, type LiquidGlassPart } from "./components/LpLiquidGlass.vue"
export { default as LpActionFan, type ActionFanItem, type ActionFanCorner, type ActionFanLabels, type ActionFanPart } from "./components/LpActionFan.vue"
export { default as LpRevealActions, type RevealActionsSide, type RevealActionsMode, type RevealActionsLabels, type RevealActionsPart } from "./components/LpRevealActions.vue"
export { useJellyPill, usePillMode, type JellyPill, type JellyPillOptions, type PillMode } from "./composables/useJellyPill"
export { default as LpLikeButton, type LikeButtonLabels, type LikeButtonPart } from "./components/LpLikeButton.vue"
export type { ReactionChoice } from "./components/LpReactions.vue"
export { default as LpContextMeter, type ContextMeterLabels } from "./components/LpContextMeter.vue"
export type { OtpInputLabels } from "./components/LpOtpInput.vue"
export { default as LpTimeScrubber, type TimeScrubberLabels, type TimeScrubberPart } from "./components/LpTimeScrubber.vue"
export { parseTimeOfDay, formatTimeOfDay, displayTimeOfDay } from "./components/timeOfDay"
export { default as LpThinkingTrace, type ThinkingStep, type ThinkingTraceLabels } from "./components/LpThinkingTrace.vue"
export { sheenOnce } from "./composables/sheen"
export { animateOnce, cancelRunning } from "./composables/animateOnce"
export { springEasing } from "./composables/useSpring"
export {
  default as LpSelectionActions,
  type SelectionAction,
  type SelectionActionEvent,
  type SelectionActionsLabels,
  type SelectionActionsPart,
  type SelectionReplaceEvent,
} from "./components/LpSelectionActions.vue"
export { useWheelValue, type WheelValueOptions } from "./composables/useWheelValue"
export { clipText, DEFAULT_UI_LIMITS, headingSection, isWrapper, pickElement, renderSnapshot, type RenderSnapshotOptions, type UiLimits, type UiNode, type UiPick } from "./composables/uiTree"
export { elementId, elementOf, pageSnapshot, type PageSnapshotOptions } from "./composables/pageSnapshot"
export { actOn, type UiAction } from "./composables/pageActions"
export { default as LpPlayerBar } from "./components/LpPlayerBar.vue"
export type { PlayerBarPart } from "./components/LpPlayerBar.vue"
export { default as LpNowPlaying } from "./components/LpNowPlaying.vue"
export type { NowPlayingPart } from "./components/LpNowPlaying.vue"
export type { NowPlayingView, PlayerAction, PlayerItem, PlayerVariant, PlayerMenu, PlayerMenus, PlayerScope, PlayerWheel, PlayerWheelAct } from "./components/playerParts"
export { default as LpPlayerVolume } from "./components/LpPlayerVolume.vue"
export type { PlayerVolumePart } from "./components/LpPlayerVolume.vue"
export type { PlayerMotion } from "./components/PlayerSheet.vue"
export { default as LpPlayerButton } from "./components/LpPlayerButton.vue"
export type { PlayerButtonPart } from "./components/LpPlayerButton.vue"
export { default as LpChapterList } from "./components/LpChapterList.vue"
export type { ChapterListPart } from "./components/LpChapterList.vue"
export type { MediaKey } from "./composables/mediaKeys"
export type { PlayerUndo } from "./components/playerUndo"
export { useWakeLock } from "./composables/useWakeLock"
export { PLAYER_HOTKEYS, usePlayerHotkeys, type PlayerHotkey, type PlayerHotkeysOptions, type PlayerKey, type PlayerKeyAction, type PlayerKeyMap } from "./composables/usePlayerHotkeys"
export { default as LpPlayerControls } from "./components/LpPlayerControls.vue"
export type { PlayerControlsPart } from "./components/LpPlayerControls.vue"
export { default as LpPlayerSeek } from "./components/LpPlayerSeek.vue"
export type { PlayerSeekPart } from "./components/LpPlayerSeek.vue"
export type { StripWheel } from "./components/strip"
export { default as LpPlayerVoices } from "./components/LpPlayerVoices.vue"
export type { PlayerVoiceLevels, PlayerVoicesPart } from "./components/LpPlayerVoices.vue"
export { default as LpTrackList } from "./components/LpTrackList.vue"
export type { TrackListPart, TrackRowScope } from "./components/LpTrackList.vue"
export { default as LpLyrics } from "./components/LpLyrics.vue"
export type { LyricsPart } from "./components/LpLyrics.vue"
export { default as LpCoverArt } from "./components/LpCoverArt.vue"
export type { CoverArtPart } from "./components/LpCoverArt.vue"
export type { PlayerLabels } from "./components/playerProp"
export { createAudioPlayer, useAudioPlayer, type AudioPlayer, type AudioPlayerOptions, type PlayerPlaces, type PlayerRemoval, type PlayerSleep, type PlayerSound, type PlayerStatus } from "./composables/useAudioPlayer"
export { usePlayerClock } from "./composables/usePlayerClock"
export { createHtmlEngine, htmlEngine, type HtmlEngineOptions, type PlayerEngine, type PlayerEngineEvents, type PlayerEngineFactory, type PlayerErrorCause, type PlayerSource } from "./composables/playerEngine"
export { createMixEngine, type MixEngine, type MixEngineOptions, type MixPart } from "./composables/mixEngine"
export { PLAYER_RATES } from "./components/playerMenus"
export type { LyricBacking, LyricLine, LyricRow, LyricSyllable, LyricVoice, LyricWord } from "./composables/lyrics"
export { parseLyrics } from "./composables/lyricText"
export { parseTtml } from "./composables/lyricTtml"
export { useLyrics, type UseLyrics, type UseLyricsOptions } from "./composables/useLyrics"
export { type PlayerChapter, type PlayerPart, type PlayerTrack, type QueueEntry, type RepeatMode } from "./composables/playerQueue"
