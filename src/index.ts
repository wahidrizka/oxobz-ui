// @oxobz/ui — Entry Point
// Only components verified 100% consistent with Geist production are exported.

// Theme
export { ThemeProvider, useTheme } from './ThemeProvider';
export type { ThemeProviderProps, Theme } from './ThemeProvider';

// Utils
export { cn } from './utils/cn';
export type { Size, ColorVariant, BaseComponentProps } from './utils/types';

// Components — Verified ✅
export { Badge, badgeVariants } from './components/Badge';
export type { BadgeProps, BadgeVariantsOptions, BadgeVariant, BadgeSize, BadgeContrast } from './components/Badge';

export { Avatar, AvatarGroup, AvatarWithIcon, GitHubAvatar, GitLabAvatar, BitbucketAvatar } from './components/Avatar';
export type { AvatarProps, AvatarGroupMember, AvatarGroupProps, AvatarWithIconProps, GitAvatarProps } from './components/Avatar';

export { Stack } from './components/Stack';
export type { StackProps } from './components/Stack';

export { Text } from './components/Text';
export type { TextProps } from './components/Text';

export { Book } from './components/Book';
export type { BookProps, BookResponsiveWidth } from './components/Book';

export { Browser } from './components/Browser';
export type { BrowserProps } from './components/Browser';

export { Checkbox } from './components/Checkbox';
export type { CheckboxProps } from './components/Checkbox';

export { Radio, RadioGroup, RadioGroupItem, useRadio } from './components/Radio';
export type { RadioProps, RadioGroupProps, RadioGroupItemProps, UseRadioOptions, UseRadioReturn } from './components/Radio';

export { Label } from './components/Label';
export type { LabelProps } from './components/Label';

export { Link } from './components/Link';
export type { LinkProps, LinkVariant } from './components/Link';

export { ChoiceboxGroup, ChoiceboxGroupItem } from './components/ChoiceboxGroup';
export type { ChoiceboxGroupProps, ChoiceboxGroupItemProps } from './components/ChoiceboxGroup';

export { CodeBlock } from './components/CodeBlock';
export type { CodeBlockProps, SwitcherOption, SwitcherConfig } from './components/CodeBlock';

export { Grid, GridCell, GridCross, GridPage, GridSystem } from './components/Grid';
export type { GridCellProps, GridCrossProps, GridPageProps, GridProps, GridSystemProps } from './components/Grid';

export { Button, ButtonLink, CustomButton } from './components/Button';
export type { ButtonProps, ButtonLinkProps, CustomButtonProps, CustomButtonColors, ButtonVariant, ButtonSize, ButtonShape } from './components/Button';

export { Spinner } from './components/Spinner';
export type { SpinnerProps, SpinnerSize } from './components/Spinner';

export { Collapse, CollapseGroup, CollapseItem } from './components/Collapse';
export type { CollapseProps, CollapseGroupProps, CollapseItemProps } from './components/Collapse';

export { Input } from './components/Input';
export type { InputProps, InputSize } from './components/Input';

export { Textarea } from './components/Textarea';
export type { TextareaProps, TextareaSize } from './components/Textarea';

export { Select } from './components/Select';
export type { SelectProps, SelectSize } from './components/Select';

export { Switch, SwitchControl } from './components/Switch';
export type { SwitchProps, SwitchControlProps, SwitchSize } from './components/Switch';

export { Tooltip } from './components/Tooltip';
export type { TooltipProps, TooltipPosition, TooltipType, TooltipBoxAlign } from './components/Tooltip';

export { Note, NoteContent, NoteAction, NoteLabel } from './components/Note';
export type {
    NoteProps,
    NoteContentProps,
    NoteActionProps,
    NoteLabelProps,
    NoteSize,
    NoteVariant,
} from './components/Note';

export { Toggle } from './components/Toggle';
export type { ToggleProps, ToggleSize, ToggleColor, ToggleDirection, ToggleLabelCasing, ToggleIcon } from './components/Toggle';

export { Tabs } from './components/Tabs';
export type { TabsProps, TabsVariant, TabItem } from './components/Tabs';

export { Skeleton } from './components/Skeleton';
export type { SkeletonProps } from './components/Skeleton';

export { Snippet } from './components/Snippet';
export type { SnippetProps, SnippetType } from './components/Snippet';

export { Toasts, toasts, useToasts } from './components/Toast';
export type { ToastOptions, ToastsApi, ToastsProps, ToastType, ToastVisual } from './components/Toast';

export {
    Modal, ModalBody, ModalHeader, ModalTitle, ModalSubtitle,
    ModalInset, ModalActions, ModalAction,
} from './components/Modal';
export type {
    ModalProps, ModalBodyProps, ModalHeaderProps, ModalTitleProps,
    ModalSubtitleProps, ModalInsetProps, ModalActionsProps, ModalActionProps,
} from './components/Modal';

export { Menu, MenuContainer, MenuButton, MenuItem, MenuItemLocked, MenuLink, MenuSection, MenuDivider } from './components/Menu';
export type { MenuProps, MenuPosition, MenuCloseReason, MenuContainerProps, MenuButtonProps, MenuItemProps, MenuItemLockedProps, MenuLinkProps, MenuSectionProps, MenuDividerProps } from './components/Menu';

export { Progress } from './components/Progress';
export type { ProgressProps, ProgressType, ProgressColors, ProgressStop } from './components/Progress';

export { Pagination } from './components/Pagination';
export type { PaginationProps, PaginationLink } from './components/Pagination';

export { Slider } from './components/Slider';
export type { SliderProps } from './components/Slider';

export { LoadingDots } from './components/LoadingDots';
export type { LoadingDotsProps, LoadingDotsSize } from './components/LoadingDots';

export { Kbd } from './components/Kbd';
export type { KbdProps } from './components/Kbd';

export { StatusDot } from './components/StatusDot';
export type { StatusDotProps, StatusDotState } from './components/StatusDot';

export { Gauge } from './components/Gauge';
export type { GaugeProps, GaugeSize, GaugeArcPriority, GaugeColors } from './components/Gauge';

export {
    CommandMenu, CommandMenuInput, CommandMenuList, CommandMenuGroup, CommandMenuItem, CommandMenuDivider,
} from './components/CommandMenu';
export type {
    CommandMenuProps, CommandMenuInputProps, CommandMenuGroupProps, CommandMenuItemProps,
} from './components/CommandMenu';

export { ContextCardProvider, ContextCardTrigger } from './components/ContextCard';
export type {
    ContextCardAlign,
    ContextCardProviderProps,
    ContextCardSide,
    ContextCardTriggerProps,
} from './components/ContextCard';

export { RelativeTimeCard } from './components/RelativeTimeCard';
export type { RelativeTimeCardProps } from './components/RelativeTimeCard';

export { DestructiveConfirmationInput } from './components/DestructiveConfirmationInput';
export type { DestructiveConfirmationInputProps } from './components/DestructiveConfirmationInput';

export { SecretValue } from './components/SecretValue';
export type { SecretValueProps } from './components/SecretValue';

export { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from './components/ContextMenu';
export type {
    ContextMenuContentProps,
    ContextMenuItemProps,
    ContextMenuProps,
    ContextMenuTriggerProps,
} from './components/ContextMenu';

export { MultiSelectContent, MultiSelectRoot, MultiSelectRow, MultiSelectTrigger } from './components/MultiSelect';
export type {
    MultiSelectContentProps,
    MultiSelectRootProps,
    MultiSelectRowProps,
    MultiSelectTriggerProps,
} from './components/MultiSelect';

export { DotsMenu } from './components/DotsMenu';
export type { DotsMenuProps } from './components/DotsMenu';

export {
    Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger,
} from './components/Sheet';
export type {
    SheetCloseProps, SheetContentProps, SheetDescriptionProps, SheetFooterProps, SheetHeaderProps, SheetProps,
    SheetSide, SheetTitleProps, SheetTriggerProps, SheetVariant,
} from './components/Sheet';

export {
    FilterParamsBar, decodeDateRangeValue, encodeDateRangeValue, useFilterParam, useSearchParamState,
} from './components/FilterParams';
export type {
    AnyFilterParam, BooleanFilterParam, DateRangeFilterParam, DateRangeOptions, DateRangePreset, DateRangeValue,
    FilterOption, FilterOptionSource, FilterOptionsContext, FilterParam, FilterParamBase, FilterParamsAi, FilterParamsBarProps,
    FilterRouteParams, FilterSearchParams, MultiSelectFilterParam, ReadonlyFilterParam, SelectFilterParam,
    TextInputFilterParam, TextSearchFilterParam,
} from './components/FilterParams';

export { DestructiveActionModal } from './components/DestructiveActionModal';
export type { DestructiveActionModalProps } from './components/DestructiveActionModal';

export { PieGauge } from './components/PieGauge';
export type { PieGaugeProps } from './components/PieGauge';

export { Drawer } from './components/Drawer';
export type { DrawerProps } from './components/Drawer';
export { Combobox, ComboboxInput, ComboboxList, ComboboxOption } from './components/Combobox';
export type {
    ComboboxProps, ComboboxInputProps, ComboboxListProps, ComboboxOptionProps, ComboboxSize,
    ComboboxHandle, ComboboxOptionData,
} from './components/Combobox';

export { AddressInput, getAddressErrors } from './components/AddressInput';
export type {
    AddressChangeDetails,
    AddressCountryRules,
    AddressErrors,
    AddressField,
    AddressInputProps,
    AddressLookupContext,
    AddressLookupState,
    AddressProvider,
    AddressRegion,
    AddressSuggestion,
    AddressValue,
} from './components/AddressInput';

export { Breadcrumb, BreadcrumbItem } from './components/Breadcrumbs';
export type { BreadcrumbProps, BreadcrumbItemProps, BreadcrumbType } from './components/Breadcrumbs';

export { Card } from './components/Card';
export type { CardProps, CardDirection } from './components/Card';

export { Separator } from './components/Separator';
export type { SeparatorProps, SeparatorOrientation } from './components/Separator';

export { Description } from './components/Description';
export type { DescriptionProps } from './components/Description';

export { Error } from './components/Error';
export type { ErrorProps, ErrorContent, ErrorSize } from './components/Error';

export { EmptyState, EmptyStateIcon } from './components/EmptyState';
export type { EmptyStateProps, EmptyStateIconProps } from './components/EmptyState';

export { Feedback } from './components/Feedback';
export type { FeedbackProps, FeedbackRating, FeedbackSubmitData, FeedbackTopic, FeedbackType } from './components/Feedback';

export { CopyButton } from './components/CopyButton';
export type { CopyButtonProps } from './components/CopyButton';

export { ClearableInput } from './components/ClearableInput';
export type { ClearableInputProps } from './components/ClearableInput';

export { SearchInput } from './components/SearchInput';
export type { SearchInputProps } from './components/SearchInput';

export { LoadMoreButton } from './components/LoadMoreButton';
export type { LoadMoreButtonProps } from './components/LoadMoreButton';

export { TextWithCopyButton } from './components/TextWithCopyButton';
export type { TextWithCopyButtonProps } from './components/TextWithCopyButton';

export { ShowMore } from './components/ShowMore';
export type { ShowMoreProps } from './components/ShowMore';

export { Code } from './components/Code';
export type { CodeProps } from './components/Code';

export { MiddleTruncate } from './components/MiddleTruncate';
export type { MiddleTruncateProps } from './components/MiddleTruncate';

export { Entity, EntityContent, EntityList } from './components/Entity';
export type { EntityProps, EntityAs, EntityContentProps, EntityListProps } from './components/Entity';

export { Banner } from './components/Banner';
export type { BannerProps, BannerButton } from './components/Banner';

export { ProjectBanner } from './components/ProjectBanner';
export type { ProjectBannerProps, ProjectBannerVariant, ProjectBannerCallToAction } from './components/ProjectBanner';

export { ErrorCard } from './components/ErrorCard';
export type { ErrorCardProps } from './components/ErrorCard';

export {
    Fieldset, FieldsetContent, FieldsetTitle, FieldsetSubtitle,
    FieldsetFooter, FieldsetFooterStatus, FieldsetFooterActions, FieldsetFooterAction,
    ErrorText, WarningText, DisabledWall,
} from './components/Fieldset';
export type {
    FieldsetProps, FieldsetType, FieldsetContentProps, FieldsetTitleProps,
    FieldsetSubtitleProps, FieldsetFooterProps, FieldsetFooterStatusProps,
    FieldsetFooterActionsProps, FieldsetFooterActionProps,
    ErrorTextProps, WarningTextProps, DisabledWallProps,
} from './components/Fieldset';

export { Scroller } from './components/Scroller';
export type { ScrollerProps, ScrollerOverflow } from './components/Scroller';

export { ThemeSwitcher } from './components/ThemeSwitcher';
export type { ThemeSwitcherProps } from './components/ThemeSwitcher';

export {
    TableRoot, Table, TableColgroup, TableCol, TableHeader,
    TableRow, TableHead, TableBody, TableCell, TableCellLink, TableFooter,
} from './components/Table';
export type {
    TableRootProps, TableProps, TableColgroupProps, TableColProps, TableHeaderProps,
    TableRowProps, TableHeadProps, TableBodyProps, TableCellProps, TableCellLinkProps, TableFooterProps,
} from './components/Table';

export { Tree, Folder, File } from './components/FileTree';
export type { TreeProps, FolderProps, FileProps, FileType } from './components/FileTree';

export { JsonView, makeJsonViewHighlightPattern } from './components/JsonView';
export type { JsonViewProps, JsonValue } from './components/JsonView';

export { Phone } from './components/Phone';
export type { PhoneProps } from './components/Phone';

export { Video } from './components/Video';
export type { VideoProps } from './components/Video';

export { SplitButton, SplitButtonMenuItem } from './components/SplitButton';
export type { SplitButtonProps, SplitButtonMenuItemProps, SplitButtonVariant, SplitButtonMenuAlignment } from './components/SplitButton';

export { Calendar } from './components/Calendar';
export type {
    CalendarProps,
    CalendarSize,
    CalendarPresets,
    CalendarPresetEntry,
    CalendarPresetGroup,
    CalendarDuration,
    DateValue,
    RangeValue,
} from './components/Calendar';

// Tokens CSS export — users import via:
// import '@oxobz/ui/styles'
