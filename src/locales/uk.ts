/*
 * Ukrainian wording for every kit component, handed over once at the root:
 *
 *   app.use(lpConfig({ labels: uk }))   or   provideLpConfig({ labels: uk })
 *
 * Each scope is typed with the component's FULL labels type, so a key a
 * component adds and this pack lacks is a compile error rather than a stray
 * English word on a Ukrainian screen. `{placeholder}` tokens are kept as is:
 * the components replace them.
 *
 * Labels are plain strings, so a count cannot pick its own plural form here.
 * Where English writes "{n} selected", the pack words it so the number does
 * not have to agree ("Вибрано: {n}").
 */
import type { AddressLabels } from "../components/address"
import type { PageLabels } from "../components/LpPage.vue"
import type { TabsLabels } from "../components/LpTabs.vue"
import type { FilterBarLabels } from "../components/LpFilterBar.vue"
import type { PersonRowLabels } from "../components/LpPersonRow.vue"
import type { RatingSummaryLabels } from "../components/LpRatingSummary.vue"
import type { CalendarLabels } from "../components/calendar"
import type { PaletteLabels } from "../components/LpCommandPalette.vue"
import type { NOTIFICATION_LABELS } from "../components/notifications"
import type { CatalogItemLabels } from "../components/LpCatalogItem.vue"
import type { ResultListLabels } from "../components/LpResultList.vue"
import type { StatusLabels } from "../components/status"
import type { TimeUnitLabels } from "../components/timeSpan"
import type { CloseGuardLabels } from "../composables/useCloseGuard"
import type { PageGuardLabels } from "../composables/usePageGuard"
import type { PageMenuLabels } from "../composables/pageMenu"
import type { EmojiPickerLabels } from "../components/LpEmojiPicker.vue"
import type { WaveformLabels } from "../components/LpWaveform.vue"
import type { LikeButtonLabels } from "../components/LpLikeButton.vue"
import type { ImageAccordionLabels } from "../components/LpImageAccordion.vue"
import type { QuestionLabels } from "../components/LpQuestion.vue"
import type { TimeLanesLabels } from "../components/LpTimeLanes.vue"
import type { TimeScrubberLabels } from "../components/LpTimeScrubber.vue"
import type { ContextMeterLabels } from "../components/LpContextMeter.vue"
import type { OtpInputLabels } from "../components/LpOtpInput.vue"
import type { PaletteControlLabels } from "../composables/usePaletteCommands"
import type { HintExampleLabels } from "../components/HintSampleTag.vue"
import type { ActionBarLabels } from "../components/LpActionBar.vue"
import type { ActivityLineLabels } from "../components/LpActivityLine.vue"
import type { AppShellLabels } from "../components/LpAppShell.vue"
import type { AutocompleteLabels } from "../components/LpAutocomplete.vue"
import type { CalloutLabels } from "../editor/callout"
import type { ImageLabels } from "../editor/image"
import type { RichEditorLabels } from "../editor/LpRichEditor.vue"
import type { BadgeLabels } from "../components/LpBadge.vue"
import type { QrCodeLabels } from "../components/LpQrCode.vue"
import type { QrScannerLabels } from "../components/LpQrScanner.vue"
import type { BottomNavLabels } from "../components/LpBottomNav.vue"
import type { BreadcrumbsLabels } from "../components/LpBreadcrumbs.vue"
import type { ButtonLabels } from "../components/LpButton.vue"
import type { ChartText } from "../components/LpChart.vue"
import type { CodeBlockLabels } from "../components/LpCodeBlock.vue"
import type { CodeDisplayLabels } from "../components/LpCodeDisplay.vue"
import type { ColorPickerLabels } from "../components/LpColorPicker.vue"
import type { McTextInputLabels } from "../components/LpMcTextInput.vue"
import type { ConfirmLabels } from "../components/LpConfirmDialog.vue"
import type { ContextSwitcherLabels } from "../components/LpContextSwitcher.vue"
import type { CopyButtonLabels } from "../components/LpCopyButton.vue"
import type { CountdownLabels } from "../components/LpCountdown.vue"
import type { DataListLabels } from "../components/LpDataList.vue"
import type { InsightLabels } from "../components/LpInsight.vue"
import type { DatePickerLabels } from "../components/LpDatePicker.vue"
import type { DateRangePickerLabels } from "../components/LpDateRangePicker.vue"
import type { DrawerLabels } from "../components/LpDrawer.vue"
import type { DraftNoticeLabels } from "../components/LpDraftNotice.vue"
import type { DropzoneLabels } from "../components/LpDropzone.vue"
import type { EditableLabels } from "../components/LpEditable.vue"
import type { FileTreeLabels } from "../components/LpFileTree.vue"
import type { GaugeLabels } from "../components/LpGauge.vue"
import type { HintLayerLabels } from "../components/LpHintLayer.vue"
import type { HintsLabels } from "../components/LpHints.vue"
import type { ImageEditorLabels } from "../components/LpImageEditor.vue"
import type { InputLabels } from "../components/LpInput.vue"
import type { InspectorLabels } from "../components/LpInspector.vue"
import type { LightboxLabels } from "../components/LpLightbox.vue"
import type { LoaderLabels } from "../components/LpLoader.vue"
import type { LogInspectorLabels } from "../components/LpLogInspector.vue"
import type { LogViewerLabels } from "../components/LpLogViewer.vue"
import type { MapPickerLabels } from "../components/LpMapPicker.vue"
import type { MenuLabels } from "../components/menuItems"
import type { MediaGalleryLabels } from "../components/LpMediaGallery.vue"
import type { ModalLabels } from "../components/LpModal.vue"
import type { ModalNavLabels } from "../components/LpModalNav.vue"
import type { NumberFieldLabels } from "../components/LpNumberField.vue"
import type { PaginationLabels } from "../components/LpPagination.vue"
import type { PaletteThemeLabels } from "../components/LpPaletteTheme.vue"
import type { PasswordInputLabels } from "../components/LpPasswordInput.vue"
import type { PhoneInputLabels } from "../components/LpPhoneInput.vue"
import type { PieText } from "../components/LpPie.vue"
import type { StepperLabels } from "../components/LpStepper.vue"
import type { PipelineLabels } from "../components/LpPipeline.vue"
import type { QuotaLabels } from "../components/LpQuota.vue"
import type { RangeCalendarLabels } from "../components/LpRangeCalendar.vue"
import type { RepeaterLabels } from "../components/LpRepeater.vue"
import type { SecretFieldLabels } from "../components/LpSecretField.vue"
import type { SelectLabels } from "../components/LpSelect.vue"
import type { ShortcutsLabels } from "../components/LpShortcutsDialog.vue"
import type { AvatarGroupLabels } from "../components/LpAvatarGroup.vue"
import type { ImageCompareLabels } from "../components/LpImageCompare.vue"
import type { ReactionsLabels } from "../components/LpReactions.vue"
import type { PasswordStrengthLabels } from "../components/passwordStrength"
import type { SortableListLabels } from "../components/LpSortableList.vue"
import type { SplitPaneLabels } from "../components/LpSplitPane.vue"
import type { AgentStatusLabels } from "../components/LpAgentStatus.vue"
import type { ThinkingTraceLabels } from "../components/LpThinkingTrace.vue"
import type { ChatComposerLabels } from "../components/LpChatComposer.vue"
import type { FileChipsLabels } from "../components/FileChips.vue"
import type { ChatThreadLabels } from "../components/LpChatThread.vue"
import type { FileRefusalsLabels } from "../components/FileRefusals.vue"
import type { TextareaLabels } from "../components/LpTextarea.vue"
import type { GhostInputLabels } from "../components/LpGhostInput.vue"
import type { SelectionActionsLabels } from "../components/LpSelectionActions.vue"
import type { MentionLabels } from "../components/FieldMentions.vue"
import type { SoundToggleLabels } from "../components/LpSoundToggle.vue"
import type { CarouselLabels } from "../components/LpCarousel.vue"
import type { RatingLabels } from "../components/LpRating.vue"
import type { SignaturePadLabels } from "../components/LpSignaturePad.vue"
import type { SwipeDeckLabels } from "../components/LpSwipeDeck.vue"
import type { PullToRefreshLabels } from "../components/LpPullToRefresh.vue"
import type { ChecklistLabels } from "../components/LpChecklist.vue"
import type { RadialMenuLabels } from "../components/LpRadialMenu.vue"
import type { ActionFanLabels } from "../components/LpActionFan.vue"
import type { RevealActionsLabels } from "../components/LpRevealActions.vue"
import type { ConfigFormLabels } from "../components/configForm"
import type { BannerLabels } from "../components/LpBanner.vue"
import type { SplitButtonLabels } from "../components/LpSplitButton.vue"
import type { UploadListLabels } from "../components/LpUploadList.vue"
import type { TaskListLabels } from "../components/LpTaskList.vue"
import type { TaskBadgeLabels } from "../components/LpTaskBadge.vue"
import type { ConsoleInputLabels } from "../components/LpConsoleInput.vue"
import type { DiffLabels } from "../components/LpDiff.vue"
import type { EmailPreviewLabels } from "../components/LpEmailPreview.vue"
import type { JsonViewLabels } from "../components/LpJsonView.vue"
import type { TreeSelectLabels } from "../components/LpTreeSelect.vue"
import type { HeatmapLabels } from "../components/LpHeatmap.vue"
import type { EventCalendarLabels } from "../components/LpEventCalendar.vue"
import type { AccordionLabels } from "../components/LpAccordion.vue"
import type { CheckboxGroupLabels } from "../components/LpCheckboxGroup.vue"
import type { TerminalLabels } from "../components/LpTerminal.vue"
import type { MarqueeLabels } from "../components/LpMarquee.vue"
import type { BarListLabels } from "../components/LpBarList.vue"
import type { SlideConfirmLabels } from "../components/LpSlideConfirm.vue"
import type { SidebarLabels } from "../components/LpSidebar.vue"
import type { SidebarAccountLabels } from "../components/LpSidebarAccount.vue"
import type { SidebarMetaLabels } from "../components/sidebar"
import type { SparklineLabels } from "../components/LpSparkline.vue"
import type { TableLabels } from "../components/LpTable.vue"
import type { TableOfContentsLabels } from "../components/LpTableOfContents.vue"
import type { TagsInputLabels } from "../components/LpTagsInput.vue"
import type { ThemeStudioLabels } from "../components/LpThemeStudio.vue"
import type { ThemeSwitcherLabels } from "../components/LpThemeSwitcher.vue"
import type { ToasterLabels } from "../components/LpToaster.vue"
import type { TopologyLabels } from "../components/LpTopologyCanvas.vue"
import type { TourLabels } from "../components/LpTour.vue"
import type { UptimeBarLabels } from "../components/LpUptimeBar.vue"
import type { VideoCompressLabels } from "../components/LpVideoCompress.vue"
import type { VideoPlayerLabels } from "../components/LpVideoPlayer.vue"
import type { PlayerLabels } from "../components/playerProp"
import type { VideoTrimLabels } from "../components/LpVideoTrim.vue"
import type { WindowLabels } from "../components/LpWindow.vue"
import type { WorkspaceSwitcherLabels } from "../components/LpWorkspaceSwitcher.vue"

/**
 * Every declared key of a labels type, required, and nothing else: an index
 * signature (`[key: string]: string`) is dropped so a misspelt key is an
 * excess-property error instead of being silently accepted.
 */
export type FullLabels<T> = { [K in keyof T as string extends K ? never : K]-?: string }


/** One full label set per scope: the shape of a complete language pack. */
export type KitLabels = {
  actionBar: FullLabels<ActionBarLabels>
  activityLine: FullLabels<ActivityLineLabels>
  addressInput: FullLabels<AddressLabels>
  appShell: FullLabels<AppShellLabels>
  autocomplete: FullLabels<AutocompleteLabels>
  badge: FullLabels<BadgeLabels>
  qrCode: FullLabels<QrCodeLabels>
  qrScanner: FullLabels<QrScannerLabels>
  bottomNav: FullLabels<BottomNavLabels>
  breadcrumbs: FullLabels<BreadcrumbsLabels>
  button: FullLabels<ButtonLabels>
  calendar: FullLabels<CalendarLabels>
  chart: FullLabels<ChartText>
  closeGuard: FullLabels<CloseGuardLabels>
  pageGuard: FullLabels<PageGuardLabels>
  pageMenu: FullLabels<PageMenuLabels>
  emojiPicker: FullLabels<EmojiPickerLabels>
  waveform: FullLabels<WaveformLabels>
  imageAccordion: FullLabels<ImageAccordionLabels>
  question: FullLabels<QuestionLabels>
  timeLanes: FullLabels<TimeLanesLabels>
  timeScrubber: FullLabels<TimeScrubberLabels>
  contextMeter: FullLabels<ContextMeterLabels>
  otpInput: FullLabels<OtpInputLabels>
  codeBlock: FullLabels<CodeBlockLabels>
  codeDisplay: FullLabels<CodeDisplayLabels>
  colorPicker: FullLabels<ColorPickerLabels>
  confirm: FullLabels<ConfirmLabels>
  contextSwitcher: FullLabels<ContextSwitcherLabels>
  copyButton: FullLabels<CopyButtonLabels>
  countdown: FullLabels<CountdownLabels>
  dataList: FullLabels<DataListLabels>
  datePicker: FullLabels<DatePickerLabels>
  dateRangePicker: FullLabels<DateRangePickerLabels>
  drawer: FullLabels<DrawerLabels>
  draftNotice: FullLabels<DraftNoticeLabels>
  dropzone: FullLabels<DropzoneLabels>
  editable: FullLabels<EditableLabels & { required: string }>
  fileTree: FullLabels<FileTreeLabels>
  gauge: FullLabels<GaugeLabels>
  hintExample: FullLabels<HintExampleLabels>
  hintLayer: FullLabels<HintLayerLabels>
  insight: FullLabels<InsightLabels>
  hints: FullLabels<HintsLabels>
  imageEditor: FullLabels<ImageEditorLabels>
  input: FullLabels<InputLabels>
  inspector: FullLabels<InspectorLabels>
  lightbox: FullLabels<LightboxLabels>
  loader: FullLabels<LoaderLabels>
  logInspector: FullLabels<LogInspectorLabels>
  logViewer: FullLabels<LogViewerLabels>
  mapPicker: FullLabels<MapPickerLabels>
  menu: FullLabels<MenuLabels>
  mediaGallery: FullLabels<MediaGalleryLabels>
  modal: FullLabels<ModalLabels>
  modalNav: FullLabels<ModalNavLabels>
  /** The deprecated keys of `NotificationLabels` are no longer read, so not required. */
  catalogItem: FullLabels<CatalogItemLabels>
  resultList: FullLabels<ResultListLabels>
  notifications: FullLabels<typeof NOTIFICATION_LABELS>
  numberField: FullLabels<NumberFieldLabels>
  pagination: FullLabels<PaginationLabels>
  palette: FullLabels<PaletteLabels>
  paletteControl: FullLabels<PaletteControlLabels>
  paletteTheme: FullLabels<PaletteThemeLabels>
  passwordInput: FullLabels<PasswordInputLabels>
  phoneInput: FullLabels<PhoneInputLabels>
  pie: FullLabels<PieText>
  stepper: FullLabels<StepperLabels>
  pipeline: FullLabels<PipelineLabels>
  quota: FullLabels<QuotaLabels>
  rangeCalendar: FullLabels<RangeCalendarLabels>
  repeater: FullLabels<RepeaterLabels>
  configForm: FullLabels<ConfigFormLabels>
  secretField: FullLabels<SecretFieldLabels>
  select: FullLabels<SelectLabels>
  shortcuts: FullLabels<ShortcutsLabels>
  sidebar: FullLabels<SidebarLabels>
  sidebarAccount: FullLabels<SidebarAccountLabels>
  sidebarMeta: FullLabels<SidebarMetaLabels>
  avatarGroup: FullLabels<AvatarGroupLabels>
  imageCompare: FullLabels<ImageCompareLabels>
  reactions: FullLabels<ReactionsLabels>
  passwordStrength: FullLabels<PasswordStrengthLabels>
  sortableList: FullLabels<SortableListLabels>
  splitPane: FullLabels<SplitPaneLabels>
  layoutCanvas: { closeTab: string }
  agentStatus: FullLabels<AgentStatusLabels>
  thinkingTrace: FullLabels<ThinkingTraceLabels>
  chatComposer: FullLabels<ChatComposerLabels>
  fileChips: FullLabels<FileChipsLabels>
  chatThread: FullLabels<ChatThreadLabels>
  fileRefusals: FullLabels<FileRefusalsLabels>
  textarea: FullLabels<TextareaLabels>
  ghostInput: FullLabels<GhostInputLabels>
  selectionActions: FullLabels<SelectionActionsLabels>
  mentions: FullLabels<MentionLabels>
  soundToggle: FullLabels<SoundToggleLabels>
  carousel: FullLabels<CarouselLabels>
  rating: FullLabels<RatingLabels>
  page: FullLabels<PageLabels>
  tabs: FullLabels<TabsLabels>
  filterBar: FullLabels<FilterBarLabels>
  personRow: FullLabels<PersonRowLabels>
  ratingSummary: FullLabels<RatingSummaryLabels>
  signaturePad: FullLabels<SignaturePadLabels>
  swipeDeck: FullLabels<SwipeDeckLabels>
  pullToRefresh: FullLabels<PullToRefreshLabels>
  checklist: FullLabels<ChecklistLabels>
  radialMenu: FullLabels<RadialMenuLabels>
  actionFan: FullLabels<ActionFanLabels>
  revealActions: FullLabels<RevealActionsLabels>
  banner: FullLabels<BannerLabels>
  splitButton: FullLabels<SplitButtonLabels>
  uploadList: FullLabels<UploadListLabels>
  taskList: FullLabels<TaskListLabels>
  taskBadge: FullLabels<TaskBadgeLabels>
  consoleInput: FullLabels<ConsoleInputLabels>
  diff: FullLabels<DiffLabels>
  emailPreview: FullLabels<EmailPreviewLabels>
  jsonView: FullLabels<JsonViewLabels>
  treeSelect: FullLabels<TreeSelectLabels>
  heatmap: FullLabels<HeatmapLabels>
  eventCalendar: FullLabels<EventCalendarLabels>
  accordion: FullLabels<AccordionLabels>
  checkboxGroup: FullLabels<CheckboxGroupLabels>
  terminal: FullLabels<TerminalLabels>
  marquee: FullLabels<MarqueeLabels>
  barList: FullLabels<BarListLabels>
  slideConfirm: FullLabels<SlideConfirmLabels>
  sparkline: FullLabels<SparklineLabels>
  status: FullLabels<StatusLabels>
  table: FullLabels<TableLabels>
  tagsInput: FullLabels<TagsInputLabels>
  themeStudio: FullLabels<ThemeStudioLabels>
  themeSwitcher: FullLabels<ThemeSwitcherLabels>
  time: FullLabels<TimeUnitLabels>
  toast: FullLabels<ToasterLabels>
  editor: FullLabels<RichEditorLabels>
  editorBlocks: Record<string, string>
  editorCallout: FullLabels<CalloutLabels>
  editorImage: FullLabels<ImageLabels>
  toc: FullLabels<TableOfContentsLabels>
  topology: FullLabels<TopologyLabels>
  tour: FullLabels<TourLabels>
  uptimeBar: FullLabels<UptimeBarLabels>
  videoCompress: FullLabels<VideoCompressLabels>
  audioPlayer: FullLabels<PlayerLabels>
  videoPlayer: FullLabels<VideoPlayerLabels>
  videoTrim: FullLabels<VideoTrimLabels>
  window: FullLabels<WindowLabels>
  workspaces: FullLabels<WorkspaceSwitcherLabels>
  likeButton: FullLabels<LikeButtonLabels>
  mcTextInput: FullLabels<McTextInputLabels>
}

export const uk: KitLabels = {
  actionBar: { dismiss: "Закрити" },
  activityLine: { busy: "Завантаження" },
  addressInput: {
    line: "Вулиця та номер будинку",
    linePlaceholder: "вул. Хрещатик, 22",
    secondLine: "Квартира, офіс (необов'язково)",
    secondLinePlaceholder: "кв. 4",
    city: "Місто",
    cityPlaceholder: "Київ",
    postalCode: "Поштовий індекс",
    postalCodePlaceholder: "01001",
    country: "Країна",
    countryPlaceholder: "Виберіть країну…",
    countrySearch: "Пошук країни…",
    pickOnMap: "Вибрати на мапі",
    mapTitle: "Виберіть місце",
    mapHint: "Клацніть на мапі, щоб поставити мітку; перетягуйте, щоб рухатися.",
    use: "Використати цю адресу",
    cancel: "Скасувати",
    searching: "Пошук…",
    noSuggestions: "Немає пропозицій",
    nothingHere: "Тут адресу не знайдено",
  },
  appShell: {
    topNav: "Головне",
    openMenu: "Відкрити меню",
    skipToContent: "Перейти до вмісту",
    backToTop: "Догори",
    aside: "Подробиці",
    contextNav: "У цьому розділі",
  },
  autocomplete: { clear: "Очистити", placeholder: "Почніть вводити…", empty: "Немає пропозицій", loading: "Пошук…" },
  badge: { remove: "Прибрати" },
  qrCode: { code: "QR-код", copy: "Копіювати текст", download: "Завантажити", tooLong: "Задовгий текст для QR-коду" },
  qrScanner: { viewfinder: "Сканер QR-кодів", asking: "Чекаємо на камеру", askingHint: "Дозвольте доступ до камери у запиті браузера.", denied: "Доступ до камери заблоковано", deniedHint: "Дозвольте камеру для цього сайту в налаштуваннях сайту (значок ліворуч від адреси), потім спробуйте ще раз.", noCamera: "Камеру не знайдено", noCameraHint: "Під'єднайте камеру або введіть код вручну.", busy: "Камера зайнята", busyHint: "Її використовує інша програма чи вкладка. Закрийте її і спробуйте ще раз.", unsupported: "Цей браузер не може використати камеру тут", unsupportedHint: "Відкрийте сторінку через https у сучасному браузері або введіть код вручну.", retry: "Спробувати ще раз", pause: "Пауза", resume: "Продовжити", switchCamera: "Змінити камеру", torchOn: "Увімкнути ліхтарик", torchOff: "Вимкнути ліхтарик", found: "Код знайдено: {text}", aim: "Наведіть камеру на QR-код" },
  bottomNav: { nav: "Головне", more: "Ще" },
  breadcrumbs: { nav: "Навігаційний ланцюжок" },
  button: {
    group: "Дії",
    confirm: "Підтвердити?",
    confirmAgain: "Натисніть ще раз, щоб підтвердити",
    confirmHold: "Натисніть і утримуйте, щоб підтвердити",
    done: "Готово",
    failed: "Не вдалося",
  },
  calendar: { previous: "Попередній місяць", next: "Наступний місяць" },
  chart: {
    empty: "Немає даних",
    loading: "Завантаження",
    rightAxis: "Вимірюється за правою віссю",
    point: "Точка",
    xColumn: "Позначка",
    rangeStart: "Початок діапазону",
    rangeEnd: "Кінець діапазону",
    resetZoom: "Показати все",
  },
  closeGuard: {
    title: "Скасувати зміни?",
    description: "Зміни тут не збережено, і їх буде втрачено.",
    discard: "Скасувати зміни",
    keep: "Редагувати далі",
  },
  imageAccordion: { openImage: "Відкрити зображення в новій вкладці", copyAddress: "Копіювати адресу зображення" },
  question: { own: "Відповісти своїми словами", placeholder: "Ваша відповідь", send: "Відповісти", cancel: "Скасувати", change: "Змінити" },
  timeLanes: { empty: "Тут поки що нічого немає", loading: "Завантаження", since: "з {time}" },
  timeScrubber: { name: "Час", now: "Зараз", roundHour: "Округлити до години", hourEarlier: "На годину раніше", hourLater: "На годину пізніше" },
  contextMeter: { title: "Контекст", of: "з {limit} токенів", reading: "{used} з {limit} токенів ({percent})", copy: "Копіювати розподіл" },
  otpInput: { verified: "Підтверджено", rejected: "Невірний код", cell: "символ {n} з {total}" },
  waveform: { position: "{time} з {total}", seek: "Позиція" },
  emojiPicker: {
    search: "Пошук емодзі",
    picker: "Емодзі",
    noResults: "Нічого не знайдено",
    loading: "Завантаження…",
    empty: "Тут немає емодзі",
  },
  pageMenu: {
    back: "Назад",
    forward: "Вперед",
    reload: "Перезавантажити",
    copyPageLink: "Копіювати посилання на сторінку",
    openImage: "Відкрити зображення в новій вкладці",
    copyImageAddress: "Копіювати адресу зображення",
    saveImage: "Зберегти зображення",
  },
  pageGuard: {
    title: "Піти без збереження?",
    description: "Зміни на цій сторінці не збережено, і їх буде втрачено.",
    discard: "Піти",
    keep: "Залишитися",
  },
  codeBlock: {
    unlock: "Розблокувати для редагування",
    lock: "Заблокувати (лише читання)",
    copy: "Копіювати код",
    copied: "Скопійовано",
    imports: "імпорти",
    details: "подробиці",
    lines: "(рядків: {n})",
    suggestions: "Підказки",
    deprecated: "застаріло",
    learnMore: "Докладніше",
    lockedLine: "Цей рядок заблоковано",
    editor: "Редактор коду",
  },
  codeDisplay: {
    show: "Показати код",
    hide: "Сховати код",
    hidden: "Код приховано",
    expiresIn: "Дійсний ще",
    expired: "Термін минув",
    saved: "Я зберіг цей код",
  },
  colorPicker: {
    saturation: "Насиченість і яскравість",
    hue: "Відтінок",
    opacity: "Непрозорість",
    value: "Значення кольору",
    recent: "Недавні",
    copyHex: "Копіювати hex",
    copyRgb: "Копіювати rgb",
    copyHsl: "Копіювати hsl",
    paste: "Вставити колір",
    formatAs: "Формат",
    format_hex: "HEX",
    format_rgb: "RGB",
    format_hsl: "HSL",
    saturationValueText: "насиченість {s}%, яскравість {v}%",
    copyToast: "Скопійовано {value}",
  },
  confirm: { confirm: "Підтвердити", cancel: "Скасувати", loading: "Виконується…", failed: "Щось пішло не так.", typeToConfirm: "Введіть {text} для підтвердження" },
  contextSwitcher: { switch: "{label}, змінити", title: "Перейти до" },
  copyButton: { copy: "Копіювати", copied: "Скопійовано", failed: "Не вдалося скопіювати" },
  countdown: { left: "Залишилось {time}", done: "Час вийшов" },
  dataList: { empty: "—" },
  datePicker: {
    placeholder: "Виберіть дату",
    clear: "Очистити",
    done: "Готово",
    presets: "Швидкий вибір",
    today: "Сьогодні",
    tomorrow: "Завтра",
    inWeek: "Через тиждень",
  },
  dateRangePicker: {
    placeholder: "Виберіть період",
    clear: "Очистити",
    presets: "Швидкий вибір",
    today: "Сьогодні",
    last7: "Останні 7 днів",
    last30: "Останні 30 днів",
    thisMonth: "Цей місяць",
    lastMonth: "Минулий місяць",
    startTime: "Час початку",
    endTime: "Час завершення",
  },
  drawer: { close: "Закрити" },
  draftNotice: { found: "Незбережена чернетка", foundHint: "Збережено {when}. Нові зміни не зберігаються, доки ви не оберете.", restored: "Відновлено чернетку, збережену {when}", restore: "Відновити", discard: "Відкинути", reset: "Скинути чернетку" },
  dropzone: {
    orLink: "або посилання",
    placeholder: "https://…",
    done: "Додати",
    keys: "Enter, щоб додати · Esc, щоб повернутися",
    invalid: "Це не посилання: воно має починатися з http:// або https://",
    tooBig: "{name} завеликий: {size}, можна до {limit}",
    wrongType: "{name}: такі файли сюди не приймаються",
  },
  editable: { edit: "Змінити", empty: "Порожньо", saving: "Збереження…", failed: "Не вдалося зберегти", required: "Не може бути порожнім" },
  fileTree: {
    empty: "Немає файлів",
    emptyDescription: "Ця папка порожня.",
    // Count words: the tree picks `file` for 1 and `files` for any other
    // number, so the plural is the genitive form ("5 файлів").
    file: "файл",
    files: "файлів",
    folder: "папка",
    folders: "папок",
    search: "Пошук файлів",
    noMatches: "Немає відповідних файлів",
    rename: "Перейменувати",
    path: "Шлях",
    renameEmpty: "Введіть назву",
    renameSeparator: "Без / і \\ у назві",
    renameDuplicate: "«{name}» тут уже є",
  },
  gauge: { warning: "попередження", danger: "критично" },
  hintExample: { badge: "Приклад" },
  hintLayer: { gotIt: "Зрозуміло", badge: "Нове" },
  insight: { more: "Подробиці" },
  hints: {
    tourTitle: "Уперше на сторінці «{page}»?",
    tourText: "Хвилинний огляд того, що тут можна зробити.",
    assignedTitle: "Вас попросили переглянути «{page}»",
    assignedText: "Короткий огляд сторінки, близько хвилини.",
    newsTitle: "Що змінилося: {page}",
    newsStep: "Що нового",
    show: "Показати",
    notNow: "Не зараз",
    never: "Більше не пропонувати",
    gotIt: "Зрозуміло",
    noThanks: "Ні, дякую",
  },
  imageEditor: {
    rotateLeft: "Повернути ліворуч",
    rotateRight: "Повернути праворуч",
    zoomIn: "Збільшити",
    zoomOut: "Зменшити",
    reset: "Скинути",
    canvas: "Область кадрування: стрілки зсувають, +/− масштабують, R повертає, Alt+коліщатко обертає довільно",
    failed: "Не вдалося відкрити це зображення.",
    cors: "Сервер цього зображення не дозволяє редагувати його тут. Завантажте файл.",
  },
  input: { clear: "Очистити" },
  inspector: { close: "Закрити", empty: "Нічого не вибрано", resize: "Змінити розмір панелі", region: "Подробиці" },
  lightbox: {
    viewer: "Перегляд зображень",
    position: "Зображення {index} з {total}",
    previous: "Попереднє зображення",
    next: "Наступне зображення",
    zoomIn: "Збільшити (+)",
    zoomOut: "Зменшити (−)",
    rotate: "Повернути (R)",
    copy: "Копіювати зображення",
    download: "Завантажити",
    close: "Закрити (Esc)",
    failed: "Не вдалося завантажити це зображення.",
    spoiler: "Спойлер",
    reveal: "Показати зображення",
  },
  loader: { loading: "Завантаження…" },
  logInspector: {
    title: "Запис журналу",
    filterFields: "Фільтр полів",
    noFields: "Немає відповідних полів",
    expand: "Розгорнути {field}",
    collapse: "Згорнути {field}",
  },
  logViewer: {
    empty: "Журнал поки порожній",
    frozen: "Призупинено: відпустіть Ctrl, щоб продовжити",
    noMatch: "Немає відповідних рядків",
    showAllLevels: "Показати всі рівні",
    loadingOlder: "завантаження старіших…",
    copyMessage: "Копіювати повідомлення",
    copyLine: "Копіювати рядок",
    copyTimestamp: "Копіювати час",
    copied: "Скопійовано в буфер обміну",
    filterSource: "Фільтр за [{source}]",
    filterLevel: "Фільтр за {level}",
    identical: "Однакових рядків: {n}",
    jump: "До останніх",
    search: "Пошук у журналі",
    clearSearch: "Очистити пошук",
    previousMatch: "Попередній збіг",
    nextMatch: "Наступний збіг",
    matchCount: "{current} / {total}",
    noMatches: "Немає збігів",
    levels: "Рівні",
    regex: "Регулярний вираз",
    invalidPattern: "Неправильний шаблон",
    sources: "Джерела",
    groupRepeats: "Групувати повтори",
    download: "Завантажити",
    copySelection: "Копіювати виділене",
    traceLines: "+{n} рядків",
    hideTrace: "Сховати трейс",
    gapLines: "Пропущено рядків: {n}",
    gapBytes: "Пропущено ~{size}",
    gapUnknown: "Частину рядків пропущено",
    gapLoad: "Завантажити",
    hideInput: "Сховати мої команди",
    moreTools: "Ще",
    trace: "трасування",
    debug: "налагодження",
    info: "відомості",
    warn: "увага",
    error: "помилка",
    fatal: "аварія",
    success: "успіх",
    inputMark: "ви",
  },
  mapPicker: {
    zoomIn: "Збільшити",
    zoomOut: "Зменшити",
    locate: "Моє місцезнаходження",
    recentre: "Назад до мітки",
    map: "Мапа: стрілки зсувають, +/− масштабують, Enter ставить мітку в центрі",
  },
  menu: {
    copy: "Копіювати",
    cut: "Вирізати",
    paste: "Вставити",
    selectAll: "Виділити все",
    clear: "Очистити",
    reset: "Скинути до типового",
    undo: "Скасувати",
    redo: "Повторити",
    open: "Відкрити",
    openNewTab: "Відкрити в новій вкладці",
    copyLink: "Копіювати посилання",
    download: "Завантажити",
    pasteKeys: "Натисніть {keys}, щоб вставити: браузер не дає сторінці читати буфер обміну",
    show: "Показати",
    hide: "Сховати",
    attachFile: "Прикріпити файл…",
    acceptSuggestion: "Прийняти підказку",
    edit: "Редагувати",
    remove: "Видалити",
    copyAll: "Копіювати все",
    clearAll: "Очистити все",
    setMin: "Мінімум ({value})",
    setMax: "Максимум ({value})",
    pasteCode: "Вставити код",
    copyE164: "Копіювати в міжнародному форматі",
    copyShown: "Копіювати як показано",
    copyOneLine: "Копіювати одним рядком",
    copyDraft: "Копіювати чернетку",
    copyPath: "Копіювати шлях",
    copyName: "Копіювати назву",
    copyText: "Копіювати текст",
    copyMessage: "Копіювати повідомлення",
    copyImage: "Копіювати зображення",
    copySectionLink: "Копіювати посилання на розділ",
    openOriginal: "Відкрити оригінал",
    scrollTo: "Прокрутити сюди",
    firstPage: "Перша сторінка",
    lastPage: "Остання сторінка",
    goToPage: "Перейти на сторінку…",
    pageNumber: "Сторінка",
    go: "Перейти",
    pageSize: "Розмір сторінки",
    perPage: "{n} на сторінці",
    goToStep: "Перейти до кроку",
    startOver: "Почати спочатку",
    close: "Закрити",
    search: "Пошук",
    noMatches: "Нічого не знайдено",
    closeOthers: "Закрити інші",
    closeRight: "Закрити праворуч",
    play: "Відтворити",
    pause: "Пауза",
    dismiss: "Закрити",
    dismissAll: "Закрити всі",
    keepOpen: "Не закривати",
    maximize: "Розгорнути",
    restore: "Відновити",
    resetPlacement: "Скинути розмір і положення",
    expand: "Розгорнути",
    collapse: "Згорнути",
    // Display components: tables, code, logs, charts, status readings.
    copyCell: "Копіювати клітинку",
    copyRow: "Копіювати рядок",
    copyRowTsv: "Копіювати рядок як TSV",
    copyRowJson: "Копіювати рядок як JSON",
    copyValue: "Копіювати значення",
    copyWithLabel: "Копіювати з назвою",
    copyCode: "Копіювати код",
    copyLine: "Копіювати рядок {line}",
    wrapLines: "Переносити рядки",
    downloadAs: "Завантажити як {name}",
    copyPlain: "Копіювати без роздільників",
    copyPayload: "Копіювати дані як JSON",
    copyStack: "Копіювати стек викликів",
    copyFullText: "Копіювати весь текст",
    showFull: "Показати повністю",
    showLess: "Згорнути",
    copyDate: "Копіювати дату",
    copyIso: "Копіювати у форматі ISO 8601",
    retry: "Повторити",
    openLogs: "Відкрити журнал",
    copyId: "Копіювати ID",
    copyCsv: "Копіювати як CSV",
    copyJson: "Копіювати як JSON",
    exportPng: "Експорт у PNG",
    exportCsv: "Експорт у CSV",
    copyWithDelta: "Копіювати зі зміною",
    copyUptime: "Копіювати час роботи",
    openDay: "Відкрити день",
    openIncident: "Відкрити інцидент",
    stop: "Зупинити",
    copyColour: "Копіювати колір",
    pin: "Закріпити",
    unpin: "Відкріпити",
    focus: "Показати",
    // Pickers, toggles, sliders and editors.
    selectNone: "Зняти всі",
    today: "Сьогодні",
    now: "Зараз",
    pasteDate: "Вставити дату",
    presets: "Швидкий вибір",
    thisWeek: "Цей тиждень",
    thisMonth: "Цей місяць",
    toggle: "Перемкнути",
    fullRange: "Увесь діапазон",
    first: "Перший",
    last: "Останній",
    addFavourite: "Додати в улюблені",
    removeFavourite: "Прибрати з улюблених",
    clearRecent: "Очистити недавні",
    copyCoordinates: "Копіювати координати",
    pickHere: "Вибрати це місце",
    resetView: "Скинути вигляд",
    browse: "Вибрати файли…",
    pasteFiles: "Вставити з буфера обміну",
    clearRefused: "Прибрати відхилені файли",
    addReaction: "Додати реакцію",
    removeMine: "Прибрати мою реакцію",
    aspect: "Пропорції",
    resetTrim: "Скинути обрізку",
    duplicate: "Дублювати",
    moveUp: "Перемістити вгору",
    moveDown: "Перемістити вниз",
    resetAll: "Скинути все",
    aspectFree: "Вільні",
    aspectSquare: "Квадрат",
  },
  mediaGallery: {
    gallery: "Медіа",
    image: "Зображення {n} з {total}",
    spoiler: "Спойлер",
    showSpoiler: "Спойлер: показати зображення",
    showMore: "Показати ще {n}",
  },
  modal: { close: "Закрити" },
  modalNav: { nav: "Розділи" },
  catalogItem: {
    add: "Додати",
    added: "Додано",
    remove: "Прибрати",
    open: "Відкрити",
    openPage: "Відкрити сторінку",
    copyName: "Копіювати назву",
    by: "автор: {author}",
    updated: "Оновлено",
  },
  resultList: {
    search: "Пошук",
    results: "Результати",
    filters: "Фільтри",
    resultCount: "Результатів: {count}",
    loading: "Завантаження…",
    loadMore: "Завантажити ще",
    error: "Не вдалося завантажити результати",
    retry: "Спробувати ще",
    empty: "Нічого не знайдено",
    emptyHint: "Спробуйте інші слова або менше фільтрів.",
    clearFilters: "Скинути фільтри",
    shortcutsGroup: "Результати",
    searchShortcut: "Пошук",
  },
  notifications: {
    title: "Сповіщення",
    markAllRead: "Прочитати всі",
    clear: "Очистити",
    markAsRead: "Позначити прочитаним",
    markAsUnread: "Позначити непрочитаним",
    open: "Відкрити",
    dismiss: "Закрити",
    empty: "Немає сповіщень",
    emptyUnread: "Усе переглянуто",
    // Empty on purpose: the bell falls back to `title`.
    ariaLabel: "",
    unread: "Непрочитаних: {count}",
    unreadItem: "Непрочитане",
    all: "Усі",
    unreadTab: "Непрочитані",
    today: "Сьогодні",
    yesterday: "Учора",
    earlier: "Раніше",
    settings: "Налаштування сповіщень",
    viewAll: "Усі сповіщення",
    loadMore: "Завантажити ще",
    actions: "Дії",
    showMore: "Показати повністю",
    showLess: "Згорнути",
  },
  numberField: { increase: "Збільшити", decrease: "Зменшити" },
  pagination: { nav: "Сторінки", previous: "Попередня сторінка", next: "Наступна сторінка" },
  palette: {
    people: "Люди",
    channels: "Канали",
    roles: "Ролі",
    commands: "Команди",
    help: "Довідка",
    search: "Пошук",
    pinned: "Закріплені",
    navigate: "перехід",
    pin: "Закріпити",
    unpin: "Відкріпити",
    undo: "Скасувати",
    backToResults: "Назад до результатів",
    actionFailed: "Не вдалося виконати дію.",
    submit: "Надіслати",
    running: "Виконується…",
    select: "вибрати",
    close: "закрити",
    dismiss: "Закрити",
    back: "назад",
    searching: "Пошук…",
    searchFailed: "Пошук зараз недоступний.",
    searchIncomplete: "Деякі результати не вдалося завантажити.",
    retry: "Повторити",
    showMore: "Показати ще {count}",
    actions: "дії",
    openInNewTab: "Відкрити в новій вкладці",
    copyLink: "Копіювати посилання",
    linkCopied: "Посилання скопійовано",
    noPreview: "Немає попереднього перегляду",
    title: "Палітра команд",
    description: "Знайдіть і виконайте команду.",
    esc: "esc",
    tab: "tab",
  },
  paletteControl: { focus: "Перейти до поля" },
  paletteTheme: {
    title: "Тема",
    apply: "Застосувати тему",
    revert: "Відкинути чернетку",
    sample: "Попередній перегляд",
    action: "Продовжити",
    placeholder: "Поле в цій темі",
  },
  passwordInput: { show: "Показати пароль", hide: "Сховати пароль" },
  phoneInput: {
    selectCountry: "Виберіть країну",
    placeholder: "Номер телефону",
    search: "Пошук країни…",
    searchLabel: "Пошук країн",
    empty: "Країну не знайдено",
    tooLong: "Номер телефону має щонайбільше {max} цифр",
    tooLongFor: "Номери в країні {country} мають щонайбільше {max} цифр після коду",
    tooShort: "Номер закороткий",
    tooShortFor: "Закороткий для країни {country}",
    invalidNumber: "Неправильний номер телефону",
    unknownCountry: "Невідомий код країни",
  },
  pie: { empty: "Немає даних", loading: "Завантаження", other: "Інше", total: "усього", selected: "Вибрано: {n}" },
  stepper: {
    completed: "завершено",
    current: "поточний крок",
  },
  pipeline: {
    pending: "Очікує",
    running: "Виконується",
    success: "Успішно",
    failed: "Помилка",
    skipped: "Пропущено",
    cancelled: "Скасовано",
    showDetails: "Показати подробиці",
    hideDetails: "Сховати подробиці",
  },
  quota: {
    left: "Залишилось {amount}",
    over: "Перевищено на {amount}",
    unlimited: "Без обмежень",
    reading: "Використано {used} з {limit}",
    toGo: "Ще {amount}",
    reached: "Ціль досягнуто",
    beyond: "На {amount} більше цілі",
    done: "Виконано {used} з {limit}",
  },
  rangeCalendar: { previous: "Попередній місяць", next: "Наступний місяць" },
  repeater: { add: "Додати", remove: "Видалити елемент {index}", empty: "Немає елементів" },
  configForm: {
    filter: "Фільтр налаштувань",
    filterPlaceholder: "Фільтр за ключем, назвою чи описом",
    shortcutGroup: "Налаштування",
    changed: "Змінено: {count}",
    resetAll: "Скинути все",
    general: "Загальні",
    count: "Налаштувань: {count}",
    noMatches: "Немає налаштувань для «{query}»",
    resetToDefault: "Скинути до типового ({value})",
    modified: "Змінено",
    applyLive: "Діє одразу",
    applyRestart: "Після перезапуску",
    managedSettings: "Задано в Налаштуваннях",
    managedSystem: "Задано системою",
    managedOperator: "Задано оператором",
    secretValue: "Приховано",
    openManaged: "Відкрити, де це задано",
    machine: "Машинний переклад",
    original: "Оригінал: {text}",
    source: "Джерело: {source} · {licence}",
    version: "версія {version}",
    effective: "Діє: {value} — не збігається з файлом",
    copyKey: "Копіювати ключ",
    copyValue: "Копіювати значення",
    showMore: "Показати ще {count}",
    empty: "(порожньо)",
    invalidInteger: "Введіть ціле число",
    invalidNumber: "Введіть число",
    tooSmall: "Не менше {min}",
    tooLarge: "Не більше {max}",
    pattern: "Не відповідає очікуваному формату",
    duplicateKey: "«{key}» вказано двічі",
    emptyKey: "Кожен запис потребує ключа",
    mapKey: "Ключ",
    mapValue: "Значення",
  },
  secretField: {
    show: "Показати",
    hide: "Сховати",
    regenerate: "Створити новий",
    hidden: "Приховано",
    empty: "Не задано",
    hidesIn: "Сховається автоматично",
    loadFailed: "Не вдалося отримати. Спробуйте ще раз",
  },
  uploadList: { list: "Завантаження", queued: "Очікує", progress: "{loaded} з {total}", chunks: "{done} з {total} частин", resumed: "Продовжено", retrying: "Перепідключення…", done: "Завантажено", failed: "Не вдалося", canceled: "Скасовано", cancel: "Скасувати завантаження {name}", retry: "Повторити {name}", remove: "Прибрати {name}" },
  taskList: { list: "Завдання", queued: "Очікує", running: "Виконується…", done: "Готово", failed: "Не вдалося", canceled: "Скасовано", cancel: "Скасувати {name}", retry: "Повторити {name}", remove: "Прибрати {name}", empty: "Нічого не виконується" },
  taskBadge: { title: "Фонові завдання", running: "Виконується: {count}", idle: "Нічого не виконується", clear: "Прибрати завершені" },
  consoleInput: { input: "Команда", placeholder: "Введіть команду…", send: "Надіслати", completions: "Варіантів: {n}", copy: "Копіювати", paste: "Вставити", clear: "Очистити", recent: "Недавні команди", clearHistory: "Очистити історію" },
  emailPreview: { letter: "Лист", text: "Текст", view: "Що показати", desktop: "Комп’ютер", phone: "Телефон", width: "Екран", light: "Світла", dark: "Темна", theme: "Тема", pictures: "Зображення", size: "{size} КБ зі 102 КБ, які показує Gmail" },
  diff: { summary: "Додано: {added}, вилучено: {removed}", expand: "Незмінених рядків: {n}", unified: "Разом", split: "Поруч", noChanges: "Без змін", added: "Додано", removed: "Вилучено", copyBefore: "Копіювати «до»", copyAfter: "Копіювати «після»", showAll: "Показати всі рядки", before: "До", after: "Після" },
  jsonView: { items: "Елементів: {n}", keys: "Ключів: {n}", copyPath: "Копіювати шлях", copied: "Скопійовано {path}", invalid: "Це не JSON: {error}", copyValue: "Копіювати значення", expandAll: "Розгорнути все", collapseAll: "Згорнути все" },
  treeSelect: { placeholder: "Виберіть…", search: "Пошук…", empty: "Нічого не знайдено", selected: "Вибрано: {count}", expandAll: "Розгорнути все", collapseAll: "Згорнути все" },
  heatmap: { less: "Менше", more: "Більше" },
  eventCalendar: { previous: "Попередній місяць", next: "Наступний місяць", today: "Сьогодні", more: "Ще {n}", events: "подій: {n}", previousWeek: "Попередній тиждень", nextWeek: "Наступний тиждень", allDay: "Увесь день" },
  accordion: { expandAll: "Розгорнути все", collapseAll: "Згорнути все" },
  checkboxGroup: { selectAll: "Вибрати все", clear: "Очистити" },
  terminal: { copy: "Копіювати команди", replay: "Програти знову", name: "Термінал" },
  marquee: { label: "Стрічка, що прокручується — фокус ставить на паузу" },
  barList: { more: "Ще {n}", less: "Згорнути" },
  select: {
    clear: "Очистити",
    selected: "Вибрано: {count}",
    placeholder: "Виберіть…",
    search: "Пошук…",
    searchLabel: "Пошук варіантів",
    empty: "Нічого не знайдено",
    loading: "Пошук…",
    create: "Створити «{query}»",
  },
  shortcuts: {
    title: "Клавіатурні скорочення",
    conflict: "Також призначено деінде: спрацює лише одне",
    group: "Загальні",
    then: "потім",
  },
  sortableList: {
    handle: "Перемістити {item}",
    instructions: "Пробіл — взяти, стрілки — пересунути, пробіл — покласти, Escape — скасувати.",
    grabbed: "{item} взято, позиція {position} з {total}.",
    moved: "{item} на позиції {position} з {total}.",
    dropped: "{item} покладено на позицію {position} з {total}.",
    cancelled: "Переміщення скасовано. {item} знову на позиції {position} з {total}.",
    moveTop: "На початок",
    moveUp: "Вище",
    moveDown: "Нижче",
    moveBottom: "У кінець",
  },
  agentStatus: {
    idle: "Готово до роботи",
    thinking: "Думає",
    searching: "Шукає",
    writing: "Пише",
    waiting: "Чекає на вас",
    done: "Готово",
    error: "Щось пішло не так",
  },
  thinkingTrace: {
    thinking: "Думає",
    thoughtFor: "Думав {time}",
    steps: "Кроків: {count}",
    show: "Показати кроки",
    hide: "Сховати кроки",
    copy: "Копіювати кроки",
  },
  fileChips: { open: "Відкрити", download: "Завантажити", edit: "Редагувати", copy: "Копіювати зображення", save: "Зберегти", cancel: "Скасувати", over: "Понад ліміт" },
  fileRefusals: {
    tooBig: "{name} завеликий: {size}, можна до {limit}",
    wrongType: "{name}: такі файли сюди не приймаються",
    tooMany: "{name}: місця немає, ліміт файлів — {limit}",
    full: "Досягнуто ліміту файлів: {limit}",
    overLimit: "Ліміт файлів — {limit}, зайвих: {n}",
  },
  chatThread: { jumpToLatest: "До останніх", loadingOlder: "Завантажуються давніші повідомлення", thread: "Повідомлення" },
  chatComposer: {
    placeholder: "Повідомлення…",
    send: "Надіслати",
    stop: "Зупинити",
    attach: "Додати файли",
    remove: "Прибрати {name}",
    drop: "Відпустіть, щоб додати файли",
    field: "Повідомлення",
    tooLong: "Задовге повідомлення: зайвих символів {n}",
  },
  textarea: {
    attach: "Додати файли",
    remove: "Прибрати {name}",
    drop: "Відпустіть, щоб додати файли",
  },
  carousel: {
    carousel: "Карусель",
    slide: "{n} з {total}",
    previous: "Попередній слайд",
    next: "Наступний слайд",
    goTo: "До слайда {n}",
    pause: "Пауза",
    play: "Відтворити",
  },
  rating: { rating: "Оцінка", value: "{value} з {max}", readonly: "Оцінка {value} з {max}", clear: "Скинути оцінку" },
  page: { more: "Інші дії" },
  tabs: { more: "Ще" },
  filterBar: { search: "Пошук", filters: "Фільтри", reset: "Скинути", any: "Будь-який", remove: "Прибрати фільтр {label}", find: "Пошук: {label}", clear: "Очистити", done: "Готово" },
  personRow: { you: "Ви" },
  ratingSummary: { total: "Оцінок: {n}", stars: "Оцінка {n}", average: "Середня {avg} з {max}" },
  swipeDeck: { left: "Пропустити", right: "Залишити", decided: "{item}: {choice}", done: "Усе розібрано", deck: "Картки" },
  pullToRefresh: { pull: "Потягніть, щоб оновити", release: "Відпустіть, щоб оновити", refreshing: "Оновлення…", refresh: "Оновити", done: "Оновлено", failed: "Не вдалося оновити" },
  checklist: { progress: "Виконано {done} з {total}", complete: "Усе виконано", go: "Перейти", markDone: "Позначити виконаним", markUndone: "Позначити невиконаним" },
  radialMenu: { open: "Дії" },
  actionFan: { group: "Дії" },
  revealActions: { group: "Дії" },
  banner: { dismiss: "Закрити" },
  splitButton: { more: "Інші варіанти" },
  signaturePad: {
    placeholder: "Підпишіть тут",
    pad: "Поле для підпису",
    clear: "Очистити",
    undo: "Скасувати",
    type: "Надрукувати",
    draw: "Намалювати",
    typedName: "Ваше ім'я",
    signed: "Підписано",
  },
  soundToggle: {
    toggle: "Звуки інтерфейсу",
    settings: "Налаштування звуку",
    volume: "Гучність",
    pack: "Звучання",
    preview: "Прослухати «{pack}»",
    enabled: "Звуки інтерфейсу",
    more: "Налаштування звуку…",
    soft: "М'яке",
    glass: "Скло",
    wood: "Дерево",
    minimal: "Мінімальне",
    retro: "Ретро",
    softNote: "Теплі округлі тони. Щоб чути їх сотню разів на день.",
    glassNote: "Маленькі скляні дзвіночки: легкі, світлі, звучать трохи довше.",
    woodNote: "М'який молоточок по дереву: коротко, сухо, природно.",
    minimalNote: "Короткі тихі сигнали, майже непомітні. Для інструментів, якими користуються постійно.",
    retroNote: "8-бітні сигнали, приглушені фільтром, щоб не дзижчали. Для піксельного вигляду.",
  },
  ghostInput: { suggestion: "Підказка: {text}. Натисніть Tab, щоб прийняти." },
  mentions: { list: "Підказки", empty: "Нічого не знайдено", loading: "Шукаємо…", count: "підказок: {n}" },
  selectionActions: {
    actions: "Дії з виділеним",
    explain: "Пояснити",
    improve: "Покращити",
    shorten: "Скоротити",
    more: "Більше дій",
    thinking: "Думаю…",
    rewritten: "Переписано",
    failed: "Не вдалося",
    close: "Закрити",
    copy: "Копіювати",
    hint: "Дії з виділеним: натисніть {keys}",
  },
  layoutCanvas: { closeTab: "Закрити {title}" },
  splitPane: { divider: "Змінити розмір панелей", reset: "Скинути розмір", collapse: "Згорнути", expand: "Розгорнути" },
  avatarGroup: { group: "Люди", more: "ще {n}" },
  imageCompare: {
    before: "До",
    after: "Після",
    divider: "Розділювач між «до» і «після»",
    showBefore: "Показати «до»",
    showAfter: "Показати «після»",
    middle: "Розділити навпіл",
  },
  reactions: {
    add: "Додати реакцію",
    count: "{emoji} {count}",
    mine: "разом із вами",
    group: "Реакції",
    thumbsUp: "палець угору",
    heart: "червоне серце",
    joy: "сльози радості",
    tada: "хлопавка",
    wow: "здивування",
    sad: "плач",
    fire: "вогонь",
    eyes: "очі",
  },
  passwordStrength: {
    length: "Щонайменше {n} символів",
    cases: "Великі й малі літери",
    digit: "Цифра",
    symbol: "Символ",
    weak: "Слабкий",
    fair: "Посередній",
    good: "Добрий",
    strong: "Надійний",
    summary: "Надійність пароля: {level}",
    met: "виконано",
  },
  slideConfirm: { slide: "Проведіть, щоб підтвердити", busy: "Виконується…", done: "Готово" },
  sidebar: {
    nav: "Бічна панель",
    search: "Пошук",
    pinned: "Закріплені",
    pin: "Закріпити вгорі",
    unpin: "Відкріпити",
    pinUp: "Вище",
    pinDown: "Нижче",
    dropToPin: "Перетягніть сюди, щоб закріпити",
    expand: "Показати вкладені сторінки",
    compact: "Згорнути бічну панель",
    expandRail: "Розгорнути бічну панель",
    resize: "Перетягніть, щоб змінити розмір; подвійне клацання скидає",
  },
  sidebarAccount: { menu: "Обліковий запис: {name}", signOut: "Вийти" },
  sidebarMeta: { version: "Версія {version}", update: "Оновлення готове", restart: "Перезапустити й оновити", help: "Довідка" },
  sparkline: { empty: "Немає даних", up: "зростає", down: "спадає", flat: "без змін", latest: "останнє", loading: "Завантаження" },
  status: {
    online: "У мережі",
    offline: "Не в мережі",
    degraded: "Погіршено",
    down: "Не працює",
    maintenance: "Обслуговування",
    starting: "Запускається",
    applying: "Застосовується",
    "no-data": "Немає даних",
    unknown: "Невідомо",
  },
  table: {
    loading: "Завантаження…",
    error: "Не вдалося завантажити",
    empty: "Тут поки нічого немає",
    sortAsc: "За зростанням",
    sortDesc: "За спаданням",
    sortClear: "Скасувати сортування",
    filter: "Лише це",
    showAll: "Показати все",
    columns: "Стовпці",
    exportCsv: "Експорт CSV",
    selectAll: "Вибрати всі рядки",
    selectRow: "Вибрати цей рядок",
    shortcutsGroup: "Таблиця",
    filterColumn: "Фільтр: {column}",
    filterSearch: "Пошук значень",
    filterAll: "Усі",
    filterNone: "Жодного",
    filterInvert: "Інвертувати",
    filterOnly: "Лише",
    filterOnlyShown: "Лише ці ({count})",
    filterAddShown: "Додати ці ({count})",
    filterNoValues: "Немає відповідних значень",
    filterNothingShown: "нічого",
    clearFilter: "Скинути фільтр «{column}»",
    clearFilters: "Скинути все",
    noMatches: "Жоден рядок не відповідає фільтрам",
    resetFilters: "Скинути фільтри",
    rowCount: "{shown} з {total}",
    rowsTotal: "Рядків: {total}",
    selectedCount: "Вибрано: {count}",
    clearSelection: "Зняти виділення",
    pageSelected: "Вибрано всі рядки на сторінці ({count}).",
    selectAllMatching: "Вибрати всі ({total})",
    allMatchingSelected: "Вибрано всі ({total}).",
    columnPresets: "Набори стовпців",
    resizeColumn: "Змінити ширину: {column}",
    expandRow: "Розгорнути рядок",
    collapseRow: "Згорнути рядок",
    groupCount: "{label} ({count})",
    expandGroup: "Розгорнути {label}",
    collapseGroup: "Згорнути {label}",
    layoutTable: "Таблиця",
    layoutCards: "Картки",
    layoutList: "Список",
    layoutSwitch: "Вигляд",
    sortBy: "Сортування",
  },
  tagsInput: {
    remove: "Прибрати {tag}",
    duplicate: "{tag} уже додано",
    max: "Не більше {max}",
    added: "{tag} додано",
    removed: "{tag} прибрано",
    loading: "Пошук…",
    suggestions: "Пропозиції",
  },
  themeStudio: {
    title: "Тема",
    reset: "Скинути",
    themes: "Тема",
    system: "Системна",
    brand: "Колір бренду",
    anyBrand: "Будь-який колір бренду",
    corners: "Кути",
    sharp: "Гострі",
    round: "Округлі",
    size: "Розмір елементів",
    compact: "Компактно",
    comfortable: "Просторо",
    motion: "Анімація",
    fast: "Швидко",
    normal: "Звичайно",
    slow: "Повільно",
    default: "Типово",
    export: "Використати цю тему",
  },
  themeSwitcher: {
    trigger: "Тема: {name}. Клацніть, щоб змінити; правою кнопкою, щоб вибрати.",
    system: "Системна",
    studio: "Редактор теми",
    openStudio: "Редактор теми…",
  },
  time: { d: "\u00a0д", h: "\u00a0год", m: "\u00a0хв", s: "\u00a0с", ms: "\u00a0мс" },
  toast: { dismiss: "Закрити", copy: "Копіювати повідомлення", copied: "Скопійовано" },
  editor: {
    placeholder: "Введіть / для блоків",
    titlePlaceholder: "Без назви",
    undo: "Скасувати",
    redo: "Повторити",
    turnInto: "Перетворити на",
    insert: "Вставити",
    noBlocks: "Такого блоку немає",
    dragHandle: "Перетягніть, щоб перемістити",
    addBlock: "Додати блок нижче",
    connecting: "Підключення…",
    connected: "Збережено",
    polling: "Збережено, без живого зв'язку",
    offline: "Немає зв'язку, зміни збережено локально",
    apply: "Застосувати",
    removeLink: "Прибрати посилання",
    cut: "Вирізати",
    copy: "Копіювати",
    paste: "Вставити",
    pasteText: "Вставити як звичайний текст",
    format: "Формат",
    insertBelow: "Вставити нижче",
    duplicate: "Дублювати блок",
    deleteBlock: "Видалити блок",
    field: "Напишіть повідомлення…",
    attach: "Додати файли",
    removeFile: "Прибрати {name}",
  },
  editorBlocks: {
    "group:text": "Текст",
    "group:lists": "Списки",
    "group:layout": "Розмітка",
    "group:media": "Медіа",
    paragraph: "Текст",
    heading1: "Заголовок 1",
    heading2: "Заголовок 2",
    heading3: "Заголовок 3",
    heading4: "Заголовок 4",
    heading5: "Заголовок 5",
    heading6: "Заголовок 6",
    quote: "Цитата",
    codeBlock: "Код",
    divider: "Роздільник",
    bulletList: "Маркований список",
    orderedList: "Нумерований список",
    taskList: "Список завдань",
    table: "Таблиця",
    toggle: "Розгортання",
    callout: "Виноска",
    image: "Зображення",
    bold: "Жирний",
    italic: "Курсив",
    underline: "Підкреслений",
    strike: "Закреслений",
    code: "Код у рядку",
    highlight: "Виділення",
    link: "Посилання",
    comment: "Коментар",
    columns2: "2 колонки",
    columns3: "3 колонки",
    addRowAfter: "Додати рядок нижче",
    addColumnAfter: "Додати стовпець праворуч",
    toggleHeaderRow: "Рядок заголовків",
    deleteRow: "Видалити рядок",
    deleteColumn: "Видалити стовпець",
    deleteTable: "Видалити таблицю",
  },
  editorCallout: { info: "Примітка", success: "Порада", warning: "Увага", danger: "Небезпека" },
  editorImage: {
    center: "По центру",
    left: "Ліворуч",
    right: "Праворуч",
    wrapLeft: "Текст праворуч",
    wrapRight: "Текст ліворуч",
    caption: "Додати підпис",
    resize: "Потягніть, щоб змінити розмір",
  },
  toc: { title: "На цій сторінці" },
  topology: { search: "Знайти вузол", searchResults: "Знайдено: {n}", selected: "Вибрано: {n}", timeline: "Версія" },
  tour: {
    next: "Далі",
    back: "Назад",
    done: "Готово",
    close: "Закрити огляд",
    progress: "{n} з {total}",
    perform: "Зробити за мене",
    tryIt: "Спробуйте: натисніть виділений елемент.",
    example: "Це приклад: зараз таких немає.",
  },
  uptimeBar: {
    operational: "Працює",
    degraded: "Погіршено",
    down: "Не працює",
    maintenance: "Обслуговування",
    empty: "Немає даних",
    loading: "Завантаження",
    uptime: "доступність",
  },
  videoCompress: {
    original: "Оригінал",
    p1080: "1080p",
    p720: "720p",
    p480: "480p",
    fit: "До {size}",
    quality: "Якість",
    estimate: "До ~{size} замість {original}",
    probing: "Читання відео…",
    shrink: "Стиснути",
    skip: "Завантажити як є",
    encoding: "Кодування на цьому пристрої… {percent}%",
    cancel: "Скасувати",
    unsupported: "Цей браузер не вміє кодувати відео, тому буде завантажено оригінал.",
    failed: "Не вдалося закодувати: {error}",
    bigger: "Результат не був би меншим, тож краще оригінал.",
  },
  audioPlayer: {
    region: "Музичний плеєр",
    play: "Відтворити",
    pause: "Пауза",
    previous: "Попередня пісня",
    next: "Наступна пісня",
    back: "Назад на {seconds} с",
    forward: "Вперед на {seconds} с",
    shuffle: "Перемішати",
    repeat: "Повтор",
    repeatOff: "Не повторювати",
    repeatAll: "Повтор: черга",
    repeatOne: "Повтор: ця пісня",
    seek: "Перемотування",
    position: "{time} з {total}",
    live: "Наживо",
    speed: "Швидкість",
    normalSpeed: "Звичайна",
    chapters: "Розділи",
    noChapters: "У цьому записі немає розділів",
    mute: "Вимкнути звук",
    unmute: "Увімкнути звук",
    volume: "Гучність",
    queue: "Черга",
    lyrics: "Текст пісні",
    voices: "Голоси",
    muteVoice: "Вимкнути звук: {name}",
    onlyVoice: "Слухати лише: {name}",
    retryVoice: "Завантажити знову: {name}",
    voiceWaiting: "Наздоганяє",
    voiceFailed: "Не завантажилась",
    open: "Відкрити плеєр",
    close: "Закрити плеєр",
    nowPlaying: "Зараз грає",
    upNext: "Далі",
    nothing: "Нічого не грає",
    nothingHint: "Виберіть пісню, і вона заграє тут.",
    queueEmpty: "Черга порожня",
    queueEmptyHint: "Додані пісні стануть сюди.",
    noLyrics: "Для цієї пісні немає тексту",
    toCurrentLine: "До поточного рядка",
    translation: "Переклад",
    pronunciation: "Вимова",
    languages: "Переклади та вимова",
    loading: "Завантаження",
    blocked: "Натисніть, щоб увімкнути звук",
    offline: "Немає з'єднання, чекаємо",
    errorLoad: "Не вдалося завантажити",
    errorDecode: "Файл пошкоджено",
    errorUnsupported: "Цей формат тут не відтворюється",
    retry: "Спробувати ще раз",
    skipped: "Не вдалося відтворити «{title}»",
    unavailable: "Недоступно",
    reorder: "Перемістити «{title}»",
    moveUp: "Вище",
    moveDown: "Нижче",
    moveTop: "На початок",
    moveBottom: "У кінець",
    reorderHelp: "Пробіл, щоб узяти, стрілки, щоб пересунути, пробіл, щоб покласти, Escape, щоб скасувати.",
    grabbed: "«{title}» взято, позиція {position} з {total}",
    moved: "«{title}» тепер {position} з {total}",
    dropped: "«{title}» покладено на позицію {position} з {total}",
    moveCancelled: "Переміщення скасовано. «{title}» знову на позиції {position} з {total}",
    remove: "Прибрати з черги",
    removed: "«{title}» прибрано з черги",
    clearQueue: "Очистити чергу",
    cleared: "Чергу очищено",
    undo: "Повернути",
    playNext: "Грати наступною",
    addToQueue: "Додати до черги",
    toEnd: "У кінець черги",
    added: "«{title}» додано до черги",
    playTrack: "Відтворити «{title}»",
    trackMenu: "Дії для «{title}»",
    volumeUp: "Гучніше",
    volumeDown: "Тихіше",
    playPause: "Відтворити або пауза",
    jumpTo: "До десятої частки пісні",
    keys: "Клавіші плеєра",
    sleepTimer: "Таймер сну",
    sleepOff: "Вимкнено",
    sleepMinutes: "{minutes} хв",
    sleepTrack: "Після цієї пісні",
    goTo: "Перейти до {time}",
    copyTitle: "Скопіювати назву",
    copyTime: "Скопіювати час",
    copyLine: "Скопіювати рядок",
    copyLyrics: "Скопіювати весь текст",
    playFromHere: "Грати звідси",
    copied: "Скопійовано",
    copyFailed: "Не вдалося скопіювати",
  },
  videoPlayer: {
    player: "Відеоплеєр: пробіл відтворює, стрілки перемотують, F на весь екран",
    play: "Відтворити",
    pause: "Пауза",
    replay: "Ще раз",
    mute: "Вимкнути звук",
    unmute: "Увімкнути звук",
    volume: "Гучність",
    speed: "Швидкість",
    normalSpeed: "Звичайна",
    fullscreen: "На весь екран",
    exitFullscreen: "Вийти з повноекранного режиму",
    pip: "Картинка в картинці",
    exitPip: "Вийти з режиму «картинка в картинці»",
    captions: "Субтитри",
    live: "Наживо",
    seek: "Перемотування",
    failed: "Не вдалося завантажити це відео.",
    unsupported: "Цей браузер не відтворює формат цього відео.",
    back: "−{n} с",
    forward: "+{n} с",
    rewind: "Назад на {n} с",
    fastForward: "Вперед на {n} с",
    menuAt: "На {time}",
    copyTime: "Копіювати час",
    copyFrame: "Копіювати кадр",
    copiedTime: "Час скопійовано",
    copiedFrame: "Кадр скопійовано",
    copyFailed: "Не вдалося скопіювати",
  },
  videoTrim: {
    play: "Відтворити",
    pause: "Пауза",
    stepBack: "Попередній кадр",
    stepForward: "Наступний кадр",
    mute: "Вимкнути звук",
    unmute: "Увімкнути звук",
    zoomIn: "Збільшити",
    zoomOut: "Зменшити",
    zoomFit: "Усе відео",
    start: "Початок",
    end: "Кінець",
    position: "Позиція",
    length: "Тривалість",
    left: "Залишилось {left} з {max}",
    overview: "Видима частина шкали",
    timeline: "Шкала часу: пробіл відтворює, стрілки крокують, I та O задають початок і кінець",
    region: "Виділена область: стрілки рухають, Shift+стрілки змінюють розмір, Delete видаляє",
    regionHint: "Протягніть по кадру, щоб виділити область",
    regionClear: "Прибрати область",
    failed: "Не вдалося завантажити це відео.",
    unsupported: "Цей браузер не відтворює формат цього відео.",
    invalidTime: "Введіть час у форматі 1:05.5",
    menuAt: "На {time}",
    setStart: "Почати тут",
    setEnd: "Закінчити тут",
    goStart: "До початку фрагмента",
    goEnd: "До кінця фрагмента",
    zoomHere: "Збільшити тут",
    volume: "Гучність",
    copyTime: "Копіювати час",
    copyFrame: "Копіювати кадр",
    copiedTime: "Час скопійовано",
    copiedFrame: "Кадр скопійовано",
    copyFailed: "Не вдалося скопіювати",
  },
  window: { close: "Закрити", move: "Перемістити вікно" },
  workspaces: {
    menu: "Робочі простори",
    create: "Новий простір",
    duplicate: "Дублювати",
    rename: "Перейменувати",
    remove: "Видалити",
    name: "Назва",
    save: "Зберегти",
    cancel: "Скасувати",
    required: "Введіть назву",
  },
  likeButton: { like: "Подобається", unlike: "Більше не подобається", copy: "Копіювати кількість" },
  mcTextInput: {
    toolbar: "Форматування",
    color: "Колір",
    custom: "Свій колір",
    gradient: "Градієнт",
    from: "Від",
    to: "До",
    addStop: "Додати колір",
    removeStop: "Прибрати цей колір",
    apply: "Застосувати",
    bold: "Жирний",
    italic: "Курсив",
    underlined: "Підкреслений",
    strikethrough: "Закреслений",
    obfuscated: "Мерехтливий",
    clear: "Прибрати форматування",
    preview: "Попередній перегляд",
    scope: "Діє на виділене, а без виділення — на весь текст",
    format: "Формат",
  },
}
